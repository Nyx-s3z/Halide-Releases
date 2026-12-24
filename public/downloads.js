(() => {
  const repo = 'Nyx-s3z/Halide-Releases';
  const version = document.getElementById('download-version');
  const windows = document.getElementById('download-windows');
  const mac = document.getElementById('download-mac');

  // The HTML contains direct release-asset URLs as fallbacks.
  // A failed GitHub API request must never disable those links.
  fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' }
  })
    .then(response => {
      if (!response.ok) throw new Error('GitHub release lookup failed');
      return response.json();
    })
    .then(release => {
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const exe = assets.find(asset => asset.name.toLowerCase().endsWith('.exe'));
      const dmg = assets.find(asset => asset.name.toLowerCase().endsWith('.dmg'));
      version.textContent = `Latest release: ${release.tag_name || release.name || 'Available now'}`;
      if (exe?.browser_download_url) {
        windows.href = exe.browser_download_url;
        windows.title = `Download ${exe.name}`;
      }
      if (dmg?.browser_download_url) {
        mac.href = dmg.browser_download_url;
        mac.title = `Download ${dmg.name}`;
      }
    })
    .catch(error => {
      console.warn('Using the built-in Halide download links:', error);
    });
})();
