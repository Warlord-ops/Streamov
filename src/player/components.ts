import { StreamLink } from '../types';

export function renderServerBtn(s: StreamLink, isFirst: boolean): string {
  let name = s.server;
  if (s.source === 'tooniboy' && (s as any).displayName) name = (s as any).displayName;
  if (s.source === 'reanime') name = s.server.replace('HD-', 'HD ');
  
  const safeUrl = s.url.replace(/'/g, "\\'");
  return `
    <button class="srv-btn ${isFirst ? 'active' : ''}" onclick="switchServer('${safeUrl}', this, '${name}')">
      <span>${name}</span>
      <span class="green-dot"></span>
    </button>`;
}

export function renderTabs(type: string, tooniboy: any[], reanime: any[], tmdbEmbeds: any[], aniEmbeds: any[]) {
  if (type === 'ani') {
    const hasReanime = reanime.length > 0;
    const hasVS = aniEmbeds.filter(e => e.server.includes('Vidstream')).length > 0;
    const hasHPlay = aniEmbeds.filter(e => e.server === 'H-PLAY').length > 0;

    return `
      <button class="tab-btn ${hasReanime ? 'active' : 'dead'}" onclick="switchServerTab('main-hd', this)">MAIN HD</button>
      <button class="tab-btn ${hasVS ? 'active' : ''}" onclick="switchServerTab('vs-embed', this)">VS EMBED</button>
      <button class="tab-btn ${hasHPlay ? 'active' : ''}" onclick="switchServerTab('h-embed', this)">H EMBED</button>
    `;
  } else {
    const hasMain = tooniboy.length > 0;
    const hasEmbeds = tmdbEmbeds.length > 0;
    return `
      <button class="tab-btn ${hasMain ? 'active' : 'dead'}" onclick="switchServerTab('main', this)">MAIN</button>
      <button class="tab-btn ${hasEmbeds ? 'active' : ''}" onclick="switchServerTab('embeds', this)">EMBEDS</button>
    `;
  }
}

export function renderServerContents(type: string, tooniboy: any[], reanime: any[], tmdbEmbeds: any[], aniEmbeds: any[]) {
  if (type === 'ani') {
    const subReanime = reanime.filter(s => s.type === 'sub');
    const dubReanime = reanime.filter(s => s.type === 'dub');
    
    const vsSub = aniEmbeds.filter(e => e.server.includes('Vidstream') && e.type === 'sub');
    const vsDub = aniEmbeds.filter(e => e.server.includes('Vidstream') && e.type === 'dub');
    const hPlay = aniEmbeds.filter(e => e.server === 'H-PLAY');

    return `
      <div class="server-content ${reanime.length > 0 ? 'active' : ''}" id="tab-main-hd">
        ${reanime.length > 0 ? `
          <div class="group"><span class="group-label">SUB</span><div class="btn-grid">${subReanime.map((s, i) => renderServerBtn(s, i === 0)).join('')}</div></div>
          <div class="group"><span class="group-label">DUB</span><div class="btn-grid">${dubReanime.map((s, i) => renderServerBtn(s, false)).join('')}</div></div>
        ` : '<div class="empty-msg">[MAIN HD] doesn\'t have this stream</div>'}
      </div>

      <div class="server-content" id="tab-vs-embed">
        ${aniEmbeds.filter(e => e.server.includes('Vidstream')).length > 0 ? `
          <div class="group"><span class="group-label">SUB</span><div class="btn-grid">${vsSub.map((s, i) => renderServerBtn(s, false)).join('')}</div></div>
          <div class="group"><span class="group-label">DUB</span><div class="btn-grid">${vsDub.map((s, i) => renderServerBtn(s, false)).join('')}</div></div>
        ` : '<div class="empty-msg">No streams found</div>'}
      </div>

      <div class="server-content" id="tab-h-embed">
        ${hPlay.length > 0 ? hPlay.map((s, i) => renderServerBtn(s, false)).join('') : '<div class="empty-msg">No streams found</div>'}
      </div>
    `;
  } else {
    return `
      <div class="server-content ${tooniboy.length > 0 ? 'active' : ''}" id="tab-main">
        ${tooniboy.length > 0 ? tooniboy.map((s, i) => renderServerBtn(s, i === 0)).join('') : '<div class="empty-msg">[MAIN] doesn\'t have this stream</div>'}
      </div>

      <div class="server-content" id="tab-embeds">
        ${tmdbEmbeds.map((s, i) => renderServerBtn(s, false)).join('')}
      </div>
    `;
  }
}
