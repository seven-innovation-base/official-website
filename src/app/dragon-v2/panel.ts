// All decorative elements are local vector paths. The figure itself is rendered by Three.js.
const paths = {
  compare: "M12 3v18M8 5H4v14h4m8-14h4v14h-4M7 9v6m10-6v6",
  layers: "m12 3 10 5-10 5L2 8Zm-9 9 9 4.5 9-4.5M3 16l9 4.5 9-4.5",
  reset: "M3.5 10a8.7 8.7 0 1 1 1 7M3.5 4v6h6",
  expand: "M3 9V3h6M3 15v6h6M21 9V3h-6m6 12v6h-6",
  contract: "M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6",
  front: "M5 5h14v14H5zM7.5 9.5h1M15.5 9.5h1M10 15h4",
  side: "m5 5 9-2 5 3v12l-5 3-9-2Zm9-2v18M7 10h1",
  back: "M5 5h14v14H5zM9 9l6 6m0-6-6 6",
  angle: "m12 2 9 5v10l-9 5-9-5V7Zm0 20V12l9-5M3 7l9 5",
  face: "M3 8V3h5M16 3h5v5m0 8v5h-5M3 16v5h5M8 10h.1m7.9 0h.1m-7 5a4 4 0 0 0 5.8 0",
  shoes: "m15 4-2 5-3 4-6 3c-1.5.7-2 3-.3 3h6.7c4 0 5.6-5 7.6-5l.5 5H20l1-9-2-5M8 14l2 3",
  play: "M7 4.5v15l12-7.5Z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  prev: "M5 5v14m14-14L9 12l10 7Z",
  next: "M19 5v14M5 5l10 7-10 7Z",
  visible: "M2 12q10-14 20 0-10 14-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  hidden: "M3 3l18 18M8 7q7-5 14 5l-3 3M4.7 9 2 12q7 9 14 5",
  close: "M5 5l14 14M5 19 19 5",
  arrow: "m5 9 7 7 7-7",
  gesture: "M7 6a8 8 0 1 1-2 10m-1-5 3-5-6-1M12 8v8m-4-4h8",
};
type Icon = keyof typeof paths;
export function icon(name: Icon) {
  return `<svg aria-hidden="true" class="sl-icon" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" fill="${
    ["play", "pause"].includes(name) ? "currentColor" : "none"
  }"><path d="${paths[name]}"/></svg>`;
}

export const views = {
  front: "正面",
  angle: "斜侧",
  side: "左侧",
  back: "背面",
  face: "面部",
  shoes: "脚步",
};
export type View = keyof typeof views;
export const layers = {
  Sprite: "星环精灵",
  Hair: "长发与刘海",
  Head: "头部与颈饰",
  Arm: "手臂与腕饰",
  Sleeve: "垂袖",
  Wings: "龙翼",
  Tail: "龙尾",
  Jewels: "腰饰",
  Skirt: "长裙",
};
export type Layer = keyof typeof layers;
export const groups: Record<Layer, RegExp> = {
  Sprite: /^Sprite/,
  Hair: /^(Hair|Fringe|Crown|Waves|Tendrils)/,
  Head: /^(Face|Horns|Ear|Neck|Eyes|Lashes|Collar)/,
  Arm: /^(Arm|Hand|Cuff)/,
  Sleeve: /^Sleeve/,
  Wings: /^Wings/,
  Tail: /^Tail/,
  Jewels: /^(Jewels|Pendants|Girdle)/,
  Skirt: /^(Skirt|Mantle)/,
};
export const allLayers = Object.keys(layers) as Layer[];
export const allViews = Object.keys(views) as View[];

function sky() {
  const spark = "M0 -13 Q1 -2 8 0Q1 2 0 13Q-1 2 -8 0Q-1 -2 0 -13Z";
  let seed = 377;
  function random() {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  }
  const repeat = (n: number, fn: (i: number) => string) =>
    Array.from({ length: n }, (_, i) => fn(i)).join("");
  return `<div class="sl-sky" aria-hidden="true">
    <svg class="sl-stardust" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      ${repeat(380, (i) => `<g transform="translate(${Math.round(1440 * random())} ${Math.round(900 * random())})" opacity="${(0.12 + 0.66 * random()).toFixed(2)}">${i % 19 ? `<circle r="${(0.22 + 1.08 * random()).toFixed(1)}" fill="${i % 4 ? "#eedaff" : "#efc593"}"/>` : `<path d="${spark}" fill="#fff1c7" transform="scale(${(0.26 + 0.48 * random()).toFixed(2)})"/>`}</g>`)}
    </svg>
    <svg class="sl-dial" viewBox="-400 -400 800 800" overflow="visible">
      <defs>
        <linearGradient id="sl-orbit" x1="0" y1="0" x2="0.3" y2="1">
          <stop stop-color="#f6dba8" stop-opacity=".06"/>
          <stop offset=".38" stop-color="#f6dba8" stop-opacity=".54"/>
          <stop offset=".64" stop-color="#eac9ab" stop-opacity=".26"/>
          <stop offset="1" stop-color="#aaa0eb" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="sl-crystal" x2=".55" y2="1">
          <stop stop-color="#f8e3c6"/><stop offset=".35" stop-color="#c7bef6"/><stop offset=".65" stop-color="#887acb"/><stop offset="1" stop-color="#f5c58e"/>
        </linearGradient>
        <g id="sl-jewel" stroke-linejoin="round">
          <path d="M0 -17 8 -1 0 19 -8 -1Z" fill="url(#sl-crystal)" stroke="#f9e2c4" stroke-width="1"/>
          <path d="M0 -17-2 -1 0 19M-8 -1 0 2 8 -1-2 -1 -8 -1" stroke="#fff9f2" stroke-width=".8" fill="none"/>
          <path d="${spark}" transform="translate(-1 -1)scale(1.9 .65)" fill="#feeee3"/>
          <path d="M0 -21v-66m0 110v22" stroke="#edc58a" stroke-width=".8"/>
          <circle cy="-32" r="2.3" fill="#e7c48d"/><circle cy="-49" r="1.6" fill="#e7c48d"/>
          <path d="${spark}" transform="translate(0 48) scale(.42)" fill="#f5d392"/>
        </g>
      </defs>
      <g stroke="url(#sl-orbit)" stroke-width=".85" fill="none">
        <circle r="296"/><circle r="300"/><circle r="368"/><circle r="425"/>
        <ellipse rx="486" ry="202" transform="rotate(-22)" stroke-width="1.1"/>
        <ellipse rx="486" ry="198" transform="rotate(-22)" stroke-width=".55"/>
      </g>
      <g stroke="#f5d092" opacity=".29" stroke-width=".8">${repeat(180, (i) => `<path transform="rotate(${i * 2})" d="M0 -299v-${i % 5 ? 2 : 7}"/>`)}</g>
      ${repeat(
        12,
        (i) => `<g transform="rotate(${i * 30}) translate(0 -300) rotate(${-i * 30})">
        <path d="${spark}" fill="#f6d192" opacity=".85" transform="scale(${i % 3 ? 0.6 : 1})"/></g>`,
      )}
      <g opacity=".72">
        <use href="#sl-jewel" transform="translate(-237 -132) scale(1.2)"/>
        <use href="#sl-jewel" transform="translate(263 -64) scale(.8)"/>
        <use href="#sl-jewel" transform="translate(-351 -27) scale(.64)"/>
      </g>
    </svg>
    <div class="sl-floor">
      <svg viewBox="-400 -55 800 110">
        <g stroke="#e5b785" fill="none" opacity=".54">
          <ellipse rx="360" ry="40"/><ellipse rx="350" ry="38.5" stroke-width=".55"/>
          <ellipse rx="289" ry="31" stroke-width=".6"/><ellipse rx="273" ry="29"/>
        </g>
        ${repeat(12, (i) => `<path d="${spark}" fill="#ffe1ab" opacity=".72" transform="translate(${Math.cos((i * Math.PI) / 6) * 356} ${Math.sin((i * Math.PI) / 6) * 40}) scale(${i % 3 ? 0.36 : 0.76})"/>`)}
      </svg>
    </div>
  </div>`;
}

export function template() {
  return `
  <section class="sl-stage" aria-label="白龙娘三维展示">
    ${sky()}
    <div class="sl-live">
      <div class="sl-loading" role="status"><i></i><span>正在载入模型</span></div>
      <div class="sl-renders" hidden></div>
    </div>
    <div class="sl-reference" hidden><div><img alt="建模参考图"/></div></div>
    <div class="sl-comparison" hidden><span>三维模型</span><span>建模参考</span></div>
  </section>
  <header class="sl-title">
    <div><span>GPT</span><i></i><span>V2</span></div>
    <h1>白龙娘</h1>
    <p><b>✦</b> 星光礼服</p>
  </header>
  <div class="sl-tools" aria-label="展示选项">
    <button type="button" data-op="compare" aria-label="参考对照" title="并排或叠合建模参考" aria-pressed="false">${icon("compare")}<span>对照</span></button>
    <button type="button" data-op="layers" aria-label="显示图层" title="图层与背景" aria-expanded="false">${icon("layers")}<span>图层</span></button>
    <button type="button" data-op="reset" aria-label="复位" title="恢复正面站姿（R）">${icon("reset")}<span>复位</span></button>
    <button type="button" data-op="fullscreen" aria-label="全屏" title="切换全屏">${icon("expand")}</button>
  </div>
  <div class="sl-match" role="group" aria-label="对照方式" hidden>
    <button type="button" data-op="split" aria-pressed="true">并排</button>
    <button type="button" data-op="overlay" aria-pressed="false">叠合</button>
    <label hidden><span>参考</span><input type="range" min="0" max="100" step="1" value="45" aria-label="参考图不透明度"/><output aria-live="off">45%</output></label>
  </div>
  <aside class="sl-layers" aria-label="显示图层" hidden>
    <header>显示图层<button type="button" data-op="close" aria-label="关闭图层">${icon("close")}</button></header>
    ${allLayers.map((layer) => `<button type="button" data-layer="${layer}" aria-pressed="true">${layers[layer]}<span>${icon("visible")}</span></button>`).join("")}
    <button type="button" data-layer="sky" aria-pressed="true">星空与地台<span>${icon("visible")}</span></button>
  </aside>
  <nav class="sl-views" aria-label="镜头">
    ${allViews.map((v) => `<button type="button" data-view="${v}" aria-pressed="${v === "front"}">${icon(v)}<span>${views[v]}</span></button>`).join("")}
  </nav>
  <div class="sl-alert" role="status" hidden><span></span><button type="button" data-op="retry">重试</button></div>
  <div class="sl-footer">
    <div class="sl-info">
      <p>原案 <strong>ZipZipPipe</strong></p>
      <p>同人作品　仅供本地预览</p>
    </div>
    <div class="sl-controls" role="group" aria-label="动作控制">
      <div class="sl-switch">
        <button type="button" data-op="pose" aria-pressed="true">站姿</button>
        <button type="button" data-op="walk" aria-pressed="false">行走</button>
      </div>
      <div class="sl-transport">
        <button type="button" data-op="prev" title="上一帧（←）" aria-label="上一帧">${icon("prev")}</button>
        <button type="button" data-op="play" title="播放 / 暂停（空格）" aria-label="播放">${icon("play")}</button>
        <button type="button" data-op="next" title="下一帧（→）" aria-label="下一帧">${icon("next")}</button>
      </div>
      <div class="sl-progress">
        <input type="range" aria-label="行走进度" id="sl-scrub" min="0" max="35" value="0"/>
        <output aria-live="off">— / 36</output>
      </div>
      <label class="sl-speed"><select aria-label="播放速度">
        ${[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => `<option value="${n}" ${n === 1 ? "selected" : ""}>${n}×</option>`).join("")}
      </select>${icon("arrow")}</label>
    </div>
    <div class="sl-tips">
      <p>拖动旋转 · 滚轮缩放</p>
      <p>右键平移 · 双击复位</p>
    </div>
  </div>`;
}
