(() => {
  const repo = 'Nyx-s3z/Halide-Releases';
  const releasesUrl = `https://github.com/${repo}/releases`;
  const version = document.getElementById('download-version');
  const windows = document.getElementById('download-windows');
  const mac = document.getElementById('download-mac');

  function setUnavailable(link, label) {
    link.href = releasesUrl;
    link.setAttribute('aria-disabled', 'true');
    link.title = label + ' installer is not available in the latest release';
  }

  fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' }
  })
    .then(response => {
      if (!response.ok) throw new Error('No published release found');
      return response.json();
    })
    .then(release => {
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const exe = assets.find(asset => asset.name.toLowerCase().endsWith('.exe'));
      const dmg = assets.find(asset => asset.name.toLowerCase().endsWith('.dmg'));

      version.textContent = `Latest release: ${release.tag_name || release.name || 'Available now'}`;
      if (exe) {
        windows.href = exe.browser_download_url;
        windows.removeAttribute('aria-disabled');
        windows.title = `Download ${exe.name}`;
      } else setUnavailable(windows, 'Windows');

      if (dmg) {
        mac.href = dmg.browser_download_url;
        mac.removeAttribute('aria-disabled');
        mac.title = `Download ${dmg.name}`;
      } else setUnavailable(mac, 'macOS');
    })
    .catch(() => {
      version.textContent = 'Downloads are available on the releases page.';
      setUnavailable(windows, 'Windows');
      setUnavailable(mac, 'macOS');
    });
})();
