const container = document.getElementById('container');
const zoneViewer = document.getElementById('zoneViewer');
let zoneFrame = document.getElementById('zoneFrame');
const searchBar = document.getElementById('searchBar');
const sortOptions = document.getElementById('sortOptions');
const downloadBtn = document.getElementById('downloadZonesBtn');
const openVisualizerBtn = document.getElementById('openVisualizerBtn');
const downloadStatus = document.getElementById('downloadStatus');
const downloadModal = document.getElementById('downloadModal');
const downloadProgress = document.getElementById('downloadProgress');
const downloadText = document.getElementById('downloadText');
const downloadCancel = document.getElementById('downloadCancel');
const downloadClose = document.getElementById('downloadClose');
const downloadVisualizerEl = document.getElementById('downloadVisualizer');
// Remote sources (used when online)
const zonesURL = "https://cdn.jsdelivr.net/gh/gn-math/assets@main/zones.json";
const coverURL = "https://cdn.jsdelivr.net/gh/gn-math/covers@main";
const htmlURL = "https://cdn.jsdelivr.net/gh/gn-math/html@main";
const CACHE_NAME = 'gn-math-cache-v1';
let zones = [];
let popularityData = {};
let zonesStatus = {}; // id -> 'queued'|'downloading'|'done'|'failed'
async function listZones() {
    // Try network first; if it fails, fall back to locally downloaded data in localStorage
    try {
        const response = await fetch(zonesURL);
        const json = await response.json();
        zones = json;
        try { localStorage.setItem('zonesData', JSON.stringify(zones)); } catch (e) {}
        await fetchPopularity();
        sortZones();
        const search = new URLSearchParams(window.location.search);
        const id = search.get('id');
        if (id) {
            const zone = zones.find(zone => zone.id + '' == id + '');
            if (zone) openZone(zone);
        }
    } catch (error) {
        // offline or network failed
        const saved = localStorage.getItem('zonesData');
        if (saved) {
            try {
                zones = JSON.parse(saved);
                await fetchPopularity();
                sortZones();
                if (downloadStatus) { downloadStatus.textContent = 'Offline: loaded saved zones'; downloadStatus.style.color = '#9c9'; }
                return;
            } catch (e) {
                console.error(e);
            }
        }
        container.innerHTML = `Error loading zones (offline/no saved data): ${error}`;
        if (downloadStatus) { downloadStatus.textContent = 'Offline: no zones cached'; downloadStatus.style.color = '#f99'; }
    }
}
async function fetchPopularity() {
    try {
        const response = await fetch("https://data.jsdelivr.com/v1/stats/packages/gh/gn-math/html@main/files?period=year");
        const data = await response.json();
        data.forEach(file => {
            const idMatch = file.name.match(/\/(\d+)\.html$/);
            if (idMatch) {
                const id = parseInt(idMatch[1]);
                popularityData[id] = file.hits.total;
            }
        });
    } catch (error) {
        popularityData[0] = 0;
    }
}

function sortZones() {
    const sortBy = sortOptions.value;
    if (sortBy === 'name') {
        zones.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'id') {
        zones.sort((a, b) => a.id - b.id);
    } else if (sortBy === 'popular') {
        zones.sort((a, b) => (popularityData[b.id] || 0) - (popularityData[a.id] || 0));
    }
    zones.sort((a, b) => (a.id === -1 ? -1 : b.id === -1 ? 1 : 0));
    displayZones(zones);
}

function displayZones(zones) {
    container.innerHTML = "";
    zones.forEach(file => {
        const zoneItem = document.createElement("div");
        zoneItem.className = "zone-item";
        zoneItem.dataset.zoneId = file.id;
        zoneItem.onclick = () => openZone(file);
        const img = document.createElement("img");
        img.src = file.cover.replace("{COVER_URL}", coverURL).replace("{HTML_URL}", htmlURL);
        zoneItem.appendChild(img);
        const nameWrap = document.createElement('div');
        nameWrap.style.display = 'flex';
        nameWrap.style.justifyContent = 'space-between';
        const btn = document.createElement("button");
        btn.textContent = file.name;
        btn.onclick = (event) => { event.stopPropagation(); openZone(file); };
        nameWrap.appendChild(btn);
        const badge = document.createElement('span');
        badge.className = 'status-badge status-queued';
        badge.textContent = 'queued';
        badge.style.right = '8px';
        nameWrap.appendChild(badge);
        zoneItem.appendChild(nameWrap);
        // store reference for visualizer updates
        zoneItem._statusBadge = badge;
        container.appendChild(zoneItem);
    });
    if (container.innerHTML === "") {
        container.innerHTML = "No zones found.";
    } else {
        document.getElementById("zoneCount").textContent = `Zones Loaded: ${zones.length}`;
    }
}

function renderVisualizer(zonesList) {
    const vis = document.getElementById('downloadVisualizer');
    const mini = document.getElementById('miniVisual');
    if (!vis) return;
    vis.innerHTML = '';
    if (mini) mini.innerHTML = '';
    zonesList.forEach(z => {
        const item = document.createElement('div');
        item.className = 'viz-item';
        item.dataset.zoneId = z.id;
        const img = document.createElement('img');
        img.src = z.cover.replace("{COVER_URL}", coverURL).replace("{HTML_URL}", htmlURL);
        item.appendChild(img);
        const nm = document.createElement('div'); nm.className='viz-name'; nm.textContent = z.name;
        item.appendChild(nm);
        const badge = document.createElement('div'); badge.className='status-badge status-queued'; badge.textContent='queued';
        item.appendChild(badge);
        vis.appendChild(item);
        if (mini) {
            const m = document.createElement('div'); m.className='mini';
            mini.appendChild(m);
            item._mini = m;
        }
        item._badge = badge;
    });
}

function updateZoneStatus(id, status) {
    zonesStatus[id] = status;
    // update container badge
    const el = document.querySelector(`.zone-item[data-zone-id="${id}"]`);
    if (el && el._statusBadge) {
        el._statusBadge.textContent = status;
        el._statusBadge.className = 'status-badge status-' + (status==='downloading'? 'downloading' : status==='done'? 'done' : status==='failed'? 'failed' : 'queued');
    }
    // update visualizer
    const v = document.querySelector(`.viz-item[data-zone-id="${id}"]`);
    if (v && v._badge) {
        v._badge.textContent = status;
        v._badge.className = 'status-badge status-' + (status==='downloading'? 'downloading' : status==='done'? 'done' : status==='failed'? 'failed' : 'queued');
    }
    // mini visual: color blocks
    const vis = document.getElementById('miniVisual');
    if (vis) {
        const idx = Array.from(document.querySelectorAll('.viz-item')).findIndex(n => n.dataset.zoneId==id);
        if (idx >= 0 && vis.children[idx]) {
            const m = vis.children[idx];
            if (status==='done') m.style.background = '#28a745';
            else if (status==='downloading') m.style.background = '#17a2b8';
            else if (status==='failed') m.style.background = '#dc3545';
            else m.style.background = '#f0ad4e';
        }
    }
    renderDownloadStats();
}

function renderDownloadStats() {
    const total = zones.length;
    const done = Object.values(zonesStatus).filter(s=>s==='done').length;
    const queued = Object.values(zonesStatus).filter(s=>s==='queued' || s==='downloading').length;
    const failed = Object.values(zonesStatus).filter(s=>s==='failed').length;
    const pct = total? Math.round((done/total)*100) : 0;
    document.getElementById('statTotal').textContent = total;
    document.getElementById('statDone').textContent = done;
    document.getElementById('statQueued').textContent = queued;
    document.getElementById('statFailed').textContent = failed;
    document.getElementById('statPct').textContent = pct+'%';
    // progress modal bar
    try { downloadProgress.style.width = pct + '%'; downloadText.textContent = `Downloading assets: ${done}/${total} (${pct}%)`; } catch(e){}
}

function filterZones() {
    const query = searchBar.value.toLowerCase();
    const filteredZones = zones.filter(zone => zone.name.toLowerCase().includes(query));
    displayZones(filteredZones);
}

function openZone(file) {
    if (file.url.startsWith("http")) {
        window.location.href = file.url;
    } else {
        const url = file.url.replace("{COVER_URL}", coverURL).replace("{HTML_URL}", htmlURL);
        // Try to load from Cache first (offline support), otherwise fetch network
        caches.match(url).then(cached => {
            if (cached) {
                return cached.text();
            }
            return fetch(url).then(r => r.text()).then(htmlText => {
                // store in cache for future offline use
                try {
                    caches.open(CACHE_NAME).then(cache => cache.put(url, new Response(htmlText)));
                } catch (e) {}
                return htmlText;
            });
        }).then(async html => {
            // Ensure iframe exists
            if (zoneFrame.contentDocument === null) {
                zoneFrame = document.createElement("iframe");
                zoneFrame.id = "zoneFrame";
                zoneViewer.appendChild(zoneFrame);
            }
            // Fix relative asset paths by injecting <base> and replacing cached assets with blob URLs
            try {
                const baseHref = url.substring(0, url.lastIndexOf('/') + 1);
                if (/<base[\s>]/i.test(html) === false) {
                    if (/\<head[^>]*\>/i.test(html)) {
                        html = html.replace(/\<head([^>]*)\>/i, `<head$1><base href="${baseHref}">`);
                    } else {
                        html = `<base href="${baseHref}">` + html;
                    }
                }
            } catch (e) { /* ignore */ }

            // Parse HTML and replace asset URLs with blob URLs from cache if available
            try {
                const parser = new DOMParser();
                const doc = parser.parseFromString(html, 'text/html');
                const selectors = 'script[src], link[rel="stylesheet"][href], img[src], source[src], video[src], audio[src]';
                const elems = Array.from(doc.querySelectorAll(selectors));
                for (const el of elems) {
                    const isLink = el.tagName.toLowerCase() === 'link';
                    const attr = isLink ? 'href' : 'src';
                    const val = el.getAttribute(attr);
                    if (!val) continue;
                    let abs;
                    try { abs = new URL(val, url).href; } catch(e){ continue; }
                    // remove analytics/tracking scripts that won't work offline
                    if (/googletagmanager|googlesyndication|google-analytics|gtag|analytics\.js/i.test(abs)) {
                        el.remove();
                        continue;
                    }
                    try {
                        const cached = await caches.match(abs);
                        if (cached) {
                            const blob = await cached.blob();
                            const blobUrl = URL.createObjectURL(blob);
                            el.setAttribute(attr, blobUrl);
                        }
                    } catch(e) { /* ignore */ }
                }
                // serialize back
                html = '<!doctype html>\n' + doc.documentElement.outerHTML;
            } catch (e) {
                // parsing failed - fall back to original html
            }

            zoneFrame.contentDocument.open();
            zoneFrame.contentDocument.write(html);
            zoneFrame.contentDocument.close();
            document.getElementById('zoneName').textContent = file.name;
            document.getElementById('zoneId').textContent = file.id;
            zoneViewer.style.display = "block";
        }).catch(error => alert("Failed to load zone: " + error));
    }
}

// Download all zones JSON and cache every zone HTML + cover image for offline use
let _downloadAbort = false;
async function downloadAllZones({auto=false} = {}) {
    // improved concurrent downloader with UI
    if (!navigator.onLine) {
        alert('You are offline — connect to the internet to download zones.');
        return;
    }
    downloadModal.style.display = 'flex';
    downloadProgress.style.width = '0%';
    downloadText.textContent = 'Fetching zones list...';
    downloadCancel.style.display = '';
    downloadClose.style.display = 'none';
    _downloadAbort = false;
    try {
        const resp = await fetch(zonesURL);
        const json = await resp.json();
        zones = json;
        try { localStorage.setItem('zonesData', JSON.stringify(zones)); } catch (e) {}

        const cache = await caches.open(CACHE_NAME);
        const total = zones.length;
        let completed = 0;
        // initialize statuses and visualizer
        zonesStatus = {};
        zones.forEach(z=> zonesStatus[z.id] = 'queued');
        renderVisualizer(zones);
        renderDownloadStats();
        const concurrency = 6;
        const queue = zones.slice();

        async function worker() {
            while (queue.length && !_downloadAbort) {
                const z = queue.shift();
                const pageUrl = z.url.replace("{COVER_URL}", coverURL).replace("{HTML_URL}", htmlURL);
                const cover = z.cover.replace("{COVER_URL}", coverURL).replace("{HTML_URL}", htmlURL);
                try {
                    updateZoneStatus(z.id, 'downloading');
                    if (downloadText) downloadText.textContent = `Downloading: ${z.name}`;
                    // Fetch page HTML
                    const pageResp = await fetch(pageUrl);
                    const pageText = await pageResp.text();
                    if (pageResp.ok) await cache.put(pageUrl, new Response(pageText, {headers: {'Content-Type':'text/html'}}));
                    // Parse HTML and collect asset URLs to cache
                    try {
                        const parser = new DOMParser();
                        const doc = parser.parseFromString(pageText, 'text/html');
                        const nodes = Array.from(doc.querySelectorAll('script[src], link[href], img[src], source[src], video[src], audio[src]'));
                        const assetUrls = new Set();
                        nodes.forEach(n => {
                            const attr = n.tagName.toLowerCase() === 'link' ? 'href' : (n.getAttribute('src') ? 'src' : 'href');
                            const val = n.getAttribute(attr);
                            if (!val) return;
                            try { assetUrls.add(new URL(val, pageUrl).href); } catch(e) {}
                        });
                        // also include cover
                        try { assetUrls.add(new URL(cover, pageUrl).href); } catch(e) {}
                        // fetch assets concurrently (limited concurrency)
                        const assetList = Array.from(assetUrls);
                        const aConcurrency = 8;
                        for (let i = 0; i < assetList.length; i += aConcurrency) {
                            const chunk = assetList.slice(i, i + aConcurrency);
                            await Promise.all(chunk.map(async (u) => {
                                try {
                                    const ar = await fetch(u);
                                    if (ar && ar.ok) await cache.put(u, ar.clone());
                                } catch (e) {
                                    // ignore individual asset failures
                                }
                            }));
                        }
                    } catch (e) {
                        // parsing/caching assets failed, continue
                    }
                    // cache cover as fallback
                    try { const r2 = await fetch(cover); if (r2.ok) await cache.put(cover, r2.clone()); } catch(e) {}
                    updateZoneStatus(z.id, 'done');
                } catch (e) {
                    updateZoneStatus(z.id, 'failed');
                }
                completed++;
                renderDownloadStats();
            }
        }

        // start workers
        const workers = Array.from({length: concurrency}, () => worker());
        await Promise.all(workers);

        if (_downloadAbort) {
            downloadText.textContent = 'Download canceled';
            if (downloadStatus) { downloadStatus.textContent = 'Canceled'; downloadStatus.style.color = '#f90'; }
        } else {
            downloadText.textContent = `Download complete (${total} zones)`;
            if (downloadStatus) { downloadStatus.textContent = `Downloaded ${total} zones`; downloadStatus.style.color = '#9c9'; }
            try { localStorage.setItem('zonesDownloaded', '1'); } catch (e) {}
            displayZones(zones);
        }
        downloadCancel.style.display = 'none';
        downloadClose.style.display = '';
    } catch (error) {
        console.error(error);
        downloadText.textContent = 'Download failed';
        if (downloadStatus) { downloadStatus.textContent = 'Download failed'; downloadStatus.style.color = '#f99'; }
        alert('Failed to download zones: ' + error);
        downloadCancel.style.display = 'none';
        downloadClose.style.display = '';
    }
}

function cancelDownload() { _downloadAbort = true; }
function closeDownloadModal() { downloadModal.style.display = 'none'; }


// Register service worker (helps caching app shell and can accept messages)
function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').then(reg => {
            console.log('Service worker registered', reg);
        }).catch(err => console.warn('SW register failed', err));
    }
}

function aboutBlank() {
    const newWindow = window.open("about:blank", "_blank");
    let zone = zones.find(zone => zone.id + '' === document.getElementById('zoneId').textContent).url.replace("{COVER_URL}", coverURL).replace("{HTML_URL}", htmlURL);
    fetch(zone).then(response => response.text()).then(html => {
        if (newWindow) {
            newWindow.document.open();
            newWindow.document.write(html);
            newWindow.document.close();
        }
    })
}

function closeZone() {
    zoneViewer.style.display = "none";
    zoneViewer.removeChild(zoneFrame);
}

function fullscreenZone() {
    if (zoneFrame.requestFullscreen) {
        zoneFrame.requestFullscreen();
    } else if (zoneFrame.mozRequestFullScreen) {
        zoneFrame.mozRequestFullScreen();
    } else if (zoneFrame.webkitRequestFullscreen) {
        zoneFrame.webkitRequestFullscreen();
    } else if (zoneFrame.msRequestFullscreen) {
        zoneFrame.msRequestFullscreen();
    }
}

function saveData() {
    let data = JSON.stringify(localStorage) + "\n\n|\n\n" + document.cookie;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([data], {
        type: "text/plain"
    }));
    link.download = `${Date.now()}.data`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function loadData(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
        const content = e.target.result;
        const [localStorageData, cookieData] = content.split("\n\n|\n\n");
        try {
            const parsedData = JSON.parse(localStorageData);
            for (let key in parsedData) {
                localStorage.setItem(key, parsedData[key]);
            }
        } catch (error) {
            console.error(error);
        }
        if (cookieData) {
            const cookies = cookieData.split("; ");
            cookies.forEach(cookie => {
                document.cookie = cookie;
            });
        }
        alert("Data loaded");
    };
    reader.readAsText(file);
}
const darkModeToggle = document.getElementById('darkModeToggle');
darkModeToggle.addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
});
// Wire download button
if (downloadBtn) downloadBtn.addEventListener('click', () => downloadAllZones({auto:false}));
if (downloadCancel) downloadCancel.addEventListener('click', cancelDownload);
if (downloadClose) downloadClose.addEventListener('click', closeDownloadModal);
if (openVisualizerBtn) openVisualizerBtn.addEventListener('click', () => {
    if (!downloadVisualizerEl) return;
    downloadVisualizerEl.style.display = downloadVisualizerEl.style.display === 'none' ? 'grid' : 'none';
});
registerServiceWorker();

// Auto-download once by default when online and not already downloaded
(async function autoDownloadIfNeeded() {
    try {
        const already = localStorage.getItem('zonesDownloaded');
        if (!already && navigator.onLine) {
            // small delay to let page settle
            setTimeout(() => downloadAllZones({auto:true}), 1000);
        }
    } catch (e) {}
})();

listZones();