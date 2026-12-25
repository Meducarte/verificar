(function () {
  var REQUEST_TIMEOUT_MS = 20000;

  function verify(query) {
    var controller = new AbortController();
    var timeout = setTimeout(function () {
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    return fetch(window.VERIFIER_CONFIG.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(query),
      signal: controller.signal
    })
      .then(function (response) {
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }
        return response.json();
      })
      .finally(function () {
        clearTimeout(timeout);
      });
  }

  window.CertificateApi = { verify: verify };
})();
