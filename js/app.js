(function () {
  var SCREEN_IDS = [
    "screen-search",
    "screen-loading",
    "screen-result",
    "screen-not-found",
    "screen-error"
  ];

  var MONTH_NAMES = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
  ];

  var STATUS_ICONS = {
    valid: '<svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    expired: '<svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
    revoked: '<svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>',
    not_found: '<svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17.5v.01"/></svg>',
    error: '<svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path d="M12 7v6"/><path d="M12 17v.01"/></svg>'
  };

  var RESULT_TEXTS = {
    valid: { cardClass: "card--valid", title: "Certificado válido" },
    expired: { cardClass: "card--expired", title: "Certificado vencido" },
    revoked: { cardClass: "card--revoked", title: "Certificado anulado" }
  };

  var lastQuery = null;
  var lastOrigin = null;
  var hasShownScreen = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function start() {
    byId("search-form").addEventListener("submit", handleSearchSubmit);
    byId("result-new-search").addEventListener("click", function () {
      goToSearch(false);
    });
    byId("not-found-new-search").addEventListener("click", function () {
      goToSearch(lastOrigin === "number");
    });
    byId("error-retry").addEventListener("click", function () {
      runQuery(lastQuery);
    });
    byId("error-new-search").addEventListener("click", function () {
      goToSearch(lastOrigin === "number");
    });

    var code = readCodeFromUrl();
    if (code) {
      runQuery({ mode: "code", code: code });
    } else {
      showScreen("screen-search");
    }
  }

  function readCodeFromUrl() {
    var value = new URLSearchParams(window.location.search).get("c");
    if (value === null) {
      return null;
    }
    var code = value.trim();
    return code === "" ? null : code;
  }

  function clearCodeFromUrl() {
    try {
      history.replaceState(null, "", window.location.pathname);
    } catch (e) {
    }
  }

  function showScreen(screenId) {
    SCREEN_IDS.forEach(function (id) {
      byId(id).hidden = id !== screenId;
    });

    var card = byId("card");
    Array.prototype.slice.call(card.classList).forEach(function (className) {
      if (className.indexOf("card--") === 0) {
        card.classList.remove(className);
      }
    });

    var isFirstSearchScreen = screenId === "screen-search" && !hasShownScreen;
    hasShownScreen = true;
    if (!isFirstSearchScreen) {
      byId(screenId).querySelector("h1").focus();
    }
  }

  function setStatusClass(className) {
    byId("card").classList.add(className);
  }

  function setFieldError(inputId, errorId, hasError) {
    var input = byId(inputId);
    byId(errorId).hidden = !hasError;
    input.classList.toggle("input--error", hasError);
    if (hasError) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
  }

  function clearFieldErrors() {
    setFieldError("number-input", "number-error", false);
    setFieldError("id-input", "id-error", false);
  }

  function handleSearchSubmit(event) {
    event.preventDefault();

    var numberInput = byId("number-input");
    var idInput = byId("id-input");
    var number = numberInput.value.trim();
    var idNumber = idInput.value.trim();

    var numberMissing = number === "";
    var idMissing = idNumber === "";
    setFieldError("number-input", "number-error", numberMissing);
    setFieldError("id-input", "id-error", idMissing);

    if (numberMissing) {
      numberInput.focus();
      return;
    }
    if (idMissing) {
      idInput.focus();
      return;
    }

    runQuery({ mode: "number", number: numberInput.value, idNumber: idInput.value });
  }

  function runQuery(query) {
    lastQuery = query;
    lastOrigin = query.mode;

    var searchButton = byId("search-button");
    searchButton.disabled = true;
    showScreen("screen-loading");

    function enableSearchButton() {
      searchButton.disabled = false;
    }

    window.CertificateApi.verify(query)
      .then(function (response) {
        enableSearchButton();
        renderResponse(response);
      })
      .catch(function () {
        enableSearchButton();
        renderError();
      });
  }

  function renderResponse(response) {
    if (!response || typeof response !== "object") {
      renderError();
      return;
    }
    switch (response.status) {
      case "valid":
      case "expired":
      case "revoked":
        renderCertificate(response.status, response.certificate);
        break;
      case "not_found":
        renderNotFound();
        break;
      default:
        renderError();
    }
  }

  function buildResultMessage(status, certificate) {
    if (status === "revoked") {
      return "Meducarte anuló este certificado. Ya no es válido.";
    }
    if (status === "expired") {
      return "Este certificado es auténtico, pero venció el " + formatDate(certificate.expiryDate) + ".";
    }
    if (certificate.expiryDate) {
      return "Este certificado es auténtico y está vigente hasta el " + formatDate(certificate.expiryDate) + ".";
    }
    return "Este certificado es auténtico y no tiene fecha de vencimiento.";
  }

  function buildDetailRows(certificate) {
    var rows = [
      ["Nombre", certificate.name],
      ["Cédula", certificate.idMasked],
      ["Curso", certificate.course]
    ];
    if (certificate.type) {
      rows.push(["Tipo", certificate.type]);
    }
    rows.push(["Número de certificado", certificate.number]);
    rows.push(["Fecha de emisión", formatDate(certificate.issueDate)]);
    rows.push(["Vencimiento", certificate.expiryDate ? formatDate(certificate.expiryDate) : "No vence"]);
    return rows;
  }

  function renderCertificate(status, certificate) {
    if (!certificate || typeof certificate !== "object") {
      renderError();
      return;
    }

    var texts = RESULT_TEXTS[status];
    showScreen("screen-result");
    setStatusClass(texts.cardClass);

    byId("screen-result").querySelector(".status-icon").innerHTML = STATUS_ICONS[status];
    byId("result-title").textContent = texts.title;
    byId("result-message").textContent = buildResultMessage(status, certificate);

    var details = byId("certificate-details");
    details.textContent = "";
    buildDetailRows(certificate).forEach(function (row) {
      var wrapper = document.createElement("div");
      wrapper.className = "detail-row";
      var term = document.createElement("dt");
      term.textContent = row[0];
      var description = document.createElement("dd");
      description.textContent = row[1];
      wrapper.appendChild(term);
      wrapper.appendChild(description);
      details.appendChild(wrapper);
    });
  }

  function renderNotFound() {
    showScreen("screen-not-found");
    setStatusClass("card--not-found");
    byId("screen-not-found").querySelector(".status-icon").innerHTML = STATUS_ICONS.not_found;

    var isCodeQuery = lastOrigin === "code";
    byId("not-found-message").textContent = isCodeQuery
      ? "Este código QR no corresponde a ningún certificado emitido por Meducarte. Puede buscarlo con el número del certificado y la cédula."
      : "No hay ningún certificado con ese número y esa cédula. Revise que estén escritos igual que en el certificado.";
    byId("not-found-new-search").textContent = isCodeQuery
      ? "Buscar con número y cédula"
      : "Revisar los datos";
  }

  function renderError() {
    showScreen("screen-error");
    setStatusClass("card--error");
    byId("screen-error").querySelector(".status-icon").innerHTML = STATUS_ICONS.error;
  }

  function goToSearch(keepValues) {
    clearCodeFromUrl();
    if (!keepValues) {
      byId("number-input").value = "";
      byId("id-input").value = "";
    }
    clearFieldErrors();
    showScreen("screen-search");
    byId("number-input").focus();
  }

  function formatDate(isoDate) {
    var parts = isoDate.split("-");
    var day = parseInt(parts[2], 10);
    var month = MONTH_NAMES[parseInt(parts[1], 10) - 1];
    return day + " de " + month + " de " + parts[0];
  }

  document.addEventListener("DOMContentLoaded", start);
})();
