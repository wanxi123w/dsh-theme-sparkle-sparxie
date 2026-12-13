// 架构（与 v1 的差别，逐条都是踩过坑换来的）：
//   1. 不走 `ctx.theme.overrideTokens`：改用一张作用域样式表，压在
//      `body[data-dsh-sparxie]` 下，这样 `transparent` / `rgba()` / 渐变都能写，
//      而且不会和宿主的偏好写入抢状态。
//   2. 背景图是 body 的真实子元素 `.spk-bg`（fixed + z-index:-1），
//      主列 `--dsw-alias-bg-base: transparent`，于是图在**内容之下**，
//      永远不会把文字冲淡。
//   3. 文字可读性靠 `text-shadow` 光晕 + 气泡加厚，不靠"把图调淡"。
//   4. 图片走 Host 路由 `/sparxie/background/<file>`，不做 base64 内联。

window.__ModuleLoader__.load({
  id: '@local/dsh-theme-sparkle-sparxie',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const ROUTE = '/sparxie';
    const BODY_ATTR = 'data-dsh-sparxie';
    const SKIN_ATTR = 'data-sparxie-skin';
    const BG_ATTR = 'data-spk-bg';
    const MARK_PRIORITY = -4;
    /** 默认那句欢迎语：设置页的「重置文案」与默认设定共用一份。 */
    const DEFAULT_HEADLINE = '欢迎来到火花的直播间！';
    const VIEW_PRESETS = [
      { id: 'daily', name: '日常', hint: '保留柔光和粒子',
        background: { dim: { light: 0.12, dark: 0.18 }, substrate: 0.25 },
        decoration: { glass: 1, clarity: 55, petals: true, frame: true, seal: true, figure: true } },
      { id: 'focus', name: '专注', hint: '加厚衬底，收起装饰',
        background: { dim: { light: 0.32, dark: 0.38 }, substrate: 0.65 },
        decoration: { glass: 2, clarity: 25, petals: false, frame: false, seal: false, figure: false } },
      { id: 'record', name: '录屏', hint: '画面更透，保留落款',
        background: { dim: { light: 0.06, dark: 0.1 }, substrate: 0.18 },
        decoration: { glass: 0, clarity: 85, petals: false, frame: true, seal: true, figure: true } },
    ];
    const CONFIG_FORMAT = 'sparxie-theme-settings-v1';

    // ---------------------------------------------------------------- palette
    // 取自本地画作：象牙白 / 墨 / 淡玫瑰 / 古金；深色侧是冷墨 + 淡紫 + 金。
    // 明暗不设开关——只跟随宿主的 body[data-dsh-sparxie="night"]。
    const RAMP = {
      '00': ['#FFFFFF', '#FFFFFF'],
      '50': ['#FBF7F3', '#FAF7FC'],
      '60': ['#F9F5F0', '#F6F2F9'],
      '75': ['#F6F1EB', '#F1ECF6'],
      '100': ['#F1EAE3', '#E8E1F0'],
      '150': ['#EAE2DA', '#DED5E7'],
      '200': ['#E0D7CD', '#D2C7DD'],
      '300': ['#CBC0B5', '#BCAFC8'],
      '400': ['#A8998F', '#9E90AC'],
      '500': ['#8D7E76', '#877A95'],
      '600': ['#71635C', '#6D627C'],
      '700': ['#594C46', '#554B62'],
      '750': ['#423833', '#443A50'],
      '800': ['#322A26', '#342C3E'],
      '850': ['#28221F', '#2A2333'],
      '875': ['#221D1A', '#241E2C'],
      '900': ['#1B1715', '#1C1725'],
      '950': ['#131110', '#14111B'],
      '1000': ['#0C0A09', '#0B0910'],
    };

    /**
     * 大面铺底（整列 / 整页）的透明度乘子。
     *
     * DSH NEXT 会把 `bg-layer-1` 铺到比旧版更大的面上，于是同一份 token
     * 在新版看起来"白了一层"。把这几项改成 color-mix + 乘子，
     * 就得到一个全局"通透度"旋钮：100 = 几乎不蒙，0 = 偏实。
     * 菜单 / 弹窗 / 输入框**不参与**缩放，避免一调就看不见。
     */
    const alphaMix = (color, percent) =>
      `color-mix(in srgb, ${color} calc(var(--spk-alpha-scale, 1) * ${percent}%), transparent)`;

    const ALIAS_LIGHT = [
      ['--dsw-alias-bg-base', 'transparent'],
      ['--dsw-alias-bg-layer-1', alphaMix('#FFFDFB', 72)],
      ['--dsw-alias-bg-layer-2', alphaMix('#F5EFE8', 68)],
      ['--dsw-alias-bg-layer-3', alphaMix('#FFFDFB', 64)],
      ['--dsw-alias-bg-overlay', 'rgba(254,251,247,.94)'],
      ['--dsw-alias-border-l1', 'rgba(43,30,36,.10)'],
      ['--dsw-alias-border-l2', 'rgba(43,30,36,.16)'],
      ['--dsw-alias-border-l3', 'rgba(43,30,36,.22)'],
      ['--dsw-alias-border-l4', 'rgba(43,30,36,.30)'],
      ['--dsw-alias-brand-primary', '#7A4E5C'],
      ['--dsw-alias-brand-text', '#FFF9F7'],
      // 发送键这类"信息蓝"按钮走 button-info-*，不跟 brand 走
      ['--dsw-alias-button-info-fill', '#7A4E5C'],
      ['--dsw-alias-button-info-hover', '#633C4A'],
      ['--dsw-alias-button-primary-hover', '#633C4A'],
      ['--dsw-alias-link', '#8A5A66'],
      ['--dsw-alias-label-primary', '#181319'],
      ['--dsw-alias-label-secondary', '#3F363F'],
      ['--dsw-alias-label-tertiary', '#6B6169'],
      ['--dsw-alias-state-error-primary', '#A8434F'],
      ['--dsw-alias-state-idle-primary', '#BDB3AE'],
      ['--dsw-alias-state-success-primary', '#4E7A5F'],
      ['--dsw-alias-state-warn-primary', '#B08234'],
      ['--dsw-specific-sidebar-fill', alphaMix('#F7F2ED', 66)],
      ['--dsw-specific-menu', 'rgba(254,251,247,.96)'],
      ['--dsw-specific-selector', 'rgba(254,251,247,.94)'],
      ['--dsw-specific-input-major', 'rgba(255,253,251,.86)'],
      ['--dsw-specific-tip', 'rgba(254,251,247,.94)'],
      ['--dsw-alias-markdown-code-block', alphaMix('#F5F0EA', 88)],
      ['--dsw-alias-markdown-inline-code', alphaMix('#F2ECE5', 92)],
      ['--dsw-alias-interactive-bg-hover', 'rgba(122,78,92,.09)'],
      ['--dsw-alias-scrollbar-bg-l1', '#E2D9D2'],
      ['--dsw-alias-tooltip-bg', '#241F26'],
      ['--dsw-alias-toast-bg', 'rgba(43,37,43,.96)'],
      ['--dsw-alias-settings-card-fill', alphaMix('#FFFDFB', 72)],
    ];

    const ALIAS_DARK = [
      ['--dsw-alias-bg-base', 'transparent'],
      ['--dsw-alias-bg-layer-1', alphaMix('#1B1822', 70)],
      ['--dsw-alias-bg-layer-2', alphaMix('#221E2A', 68)],
      ['--dsw-alias-bg-layer-3', alphaMix('#282332', 64)],
      ['--dsw-alias-bg-overlay', 'rgba(38,33,48,.94)'],
      ['--dsw-alias-border-l1', 'rgba(242,230,234,.14)'],
      ['--dsw-alias-border-l2', 'rgba(242,230,234,.20)'],
      ['--dsw-alias-border-l3', 'rgba(242,230,234,.26)'],
      ['--dsw-alias-border-l4', 'rgba(242,230,234,.34)'],
      ['--dsw-alias-brand-primary', '#E0B9C4'],
      ['--dsw-alias-brand-text', '#1A1620'],
      ['--dsw-alias-button-info-fill', '#E0B9C4'],
      ['--dsw-alias-button-info-hover', '#EFCBD5'],
      ['--dsw-alias-button-primary-hover', '#EFCBD5'],
      ['--dsw-alias-link', '#E0B9C4'],
      ['--dsw-alias-label-primary', '#FFFFFF'],
      ['--dsw-alias-label-secondary', '#E6E0EA'],
      ['--dsw-alias-label-tertiary', '#B4AABE'],
      ['--dsw-alias-state-error-primary', '#E08E97'],
      ['--dsw-alias-state-idle-primary', '#54495E'],
      ['--dsw-alias-state-success-primary', '#7FB694'],
      ['--dsw-alias-state-warn-primary', '#D9B26A'],
      ['--dsw-specific-sidebar-fill', alphaMix('#17141E', 62)],
      ['--dsw-specific-menu', 'rgba(38,33,48,.96)'],
      ['--dsw-specific-selector', 'rgba(38,33,48,.94)'],
      ['--dsw-specific-input-major', 'rgba(27,24,34,.86)'],
      ['--dsw-specific-tip', 'rgba(38,33,48,.94)'],
      ['--dsw-alias-markdown-code-block', alphaMix('#1D1926', 88)],
      ['--dsw-alias-markdown-inline-code', alphaMix('#241F2E', 92)],
      ['--dsw-alias-interactive-bg-hover', 'rgba(224,185,196,.10)'],
      ['--dsw-alias-scrollbar-bg-l1', '#352E3E'],
      ['--dsw-alias-tooltip-bg', '#342C40'],
      ['--dsw-alias-toast-bg', 'rgba(51,43,58,.96)'],
      ['--dsw-alias-settings-card-fill', alphaMix('#1B1822', 70)],
    ];

    const aliasLight = ALIAS_LIGHT.map(([name, value]) => `  ${name}:${value};`).join('\n');
    const aliasDark = ALIAS_DARK.map(([name, value]) => `  ${name}:${value};`).join('\n');
    const rampLight = Object.entries(RAMP)
      .map(([step, [light]]) => `  --dsw-static-neutral-bluish-${step}:${light};`)
      .join('\n');
    const rampDark = Object.entries(RAMP)
      .map(([step, [, dark]]) => `  --dsw-static-neutral-bluish-${step}:${dark};`)
      .join('\n');

    // ------------------------------------------------------------------- mark
    const PETAL =
      "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E" +
      "%3Cpath d='M12 1.2c4.6 4.7 6.9 8.9 6.9 12.8 0 4.6-3.1 8.6-6.9 8.6s-6.9-4-6.9-8.6c0-3.9 2.3-8.1 6.9-12.8z' " +
      "fill='%23000'/%3E%3C/svg%3E\")";

    // 欢迎徽记和预览徽章共用花枝轮廓，小尺寸下稍加粗枝条。
    function sprigMask(strokeWidth) {
      const blossoms = [[94, 34, 5], [97, 58, 3.5], [81, 41, 3]].map(([x, y, r]) => {
        const petals = [0, 72, 144, 216, 288].map((angle) =>
          `<ellipse cy="${-r * 0.62}" rx="${r * 0.34}" ry="${r * 0.6}" transform="rotate(${angle})" opacity=".92"/>`
        ).join('');
        return `<g transform="translate(${x} ${y})">${petals}<circle r="${r * 0.2}" opacity=".75"/></g>`;
      }).join('');
      const stem = 'M24 64 Q52 78 82 56 Q94 47 94 34 M76 60 Q85 64 95 59 M86 53 Q85 46 82 42';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="21 26 83 47"><path d="${stem}" fill="none" stroke="black" stroke-width="${strokeWidth}" stroke-linecap="round"/>${blossoms}</svg>`;
      return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    }

    // -------------------------------------------------------------------- css
    const CSS = `
/* 总开关关掉时 body 作用域整个撤掉，但节点还挂在 DOM 上：
   先给一层"默认隐藏"，作用域内的规则优先级更高，打开时照常显示。 */
.spk-bg,.spk-ornament,.spk-mark,.spk-hero{display:none}
/* 所有选择器都在 body[data-dsh-sparxie] 之内：停用插件即整层消失。 */
:is(body[data-dsh-sparxie],.spk-page){
  --spk-dim-light:.42; --spk-dim-dark:.5;
  --spk-hero-sprig:${sprigMask(1.15)};
  --spk-badge-sprig:${sprigMask(2.8)};
  --spk-sprig-color:#976579;
  /* 装饰的比例尺：间距、不透明度、描边。所有装饰只从这里取值，不再各调各的。 */
  --spk-gap-1:8px;
  --spk-gap-2:16px;
  --spk-gap-3:22px;
  --spk-gap-4:34px;
  --spk-o-ghost:.22;
  --spk-o-quiet:.32;
  --spk-o-soft:.58;
  --spk-o-firm:.86;
  --spk-hair:1px;
  --spk-line:0.5px;
  --spk-radius-control:10px;
  --spk-radius-surface:18px;
  --spk-motion-fast:140ms;
  --spk-motion-normal:240ms;
  --spk-motion-slow:1100ms;
  /* 玻璃强度：由 data-spk-glass 覆盖，0 清淡 / 1 标准 / 2 厚重 */
  --spk-glass-blur:16px;
  --spk-glass-sat:160%;
  /* 通透度乘子：大面铺底的 alpha 都乘它，JS 按设置写入 */
  --spk-alpha-scale:1;
  --spk-opacity-disabled:.48;
  --spk-focus-ring:0 0 0 2px rgba(122,78,92,.45);
  --spk-text-primary:#181319;
  --spk-text-secondary:#3F363F;
  --spk-text-tertiary:#6B6169;
  --spk-surface:rgba(255,253,251,.72);
  --spk-surface-hover:rgba(122,78,92,.09);
  --spk-border:rgba(43,30,36,.12);
  --spk-border-strong:rgba(43,30,36,.26);
  --spk-accent:#7A4E5C;
}
body[data-dsh-sparxie][data-spk-glass="0"]{ --spk-glass-blur:9px; --spk-glass-sat:140% }
body[data-dsh-sparxie][data-spk-glass="2"]{ --spk-glass-blur:24px; --spk-glass-sat:175% }
:is(body[data-dsh-sparxie][data-dsh-sparxie="night"],body[data-dsh-sparxie="night"] .spk-page){
  --spk-sprig-color:#F5D6E3;
  --spk-focus-ring:0 0 0 2px rgba(224,185,196,.5);
  --spk-text-primary:#FFFFFF;
  --spk-text-secondary:#E6E0EA;
  --spk-text-tertiary:#B4AABE;
  --spk-surface:rgba(27,24,34,.72);
  --spk-surface-hover:rgba(224,185,196,.10);
  --spk-border:rgba(242,230,234,.16);
  --spk-border-strong:rgba(242,230,234,.30);
  --spk-accent:#E0B9C4;
}

/* ---- token 层：底色透明，面板半透明玻璃 ---- */
body[data-dsh-sparxie][data-sparxie-skin="on"]{
${aliasLight}
${rampLight}
}
body[data-dsh-sparxie][data-sparxie-skin="on"][data-dsh-sparxie="night"]{
${aliasDark}
${rampDark}
}

/* ---- 窗口画布兜底：桌面版窗口带原生材质，html 不给底色会整屏发糊 ---- */
html:has(body[data-dsh-sparxie][data-sparxie-skin="on"]){background:#FBF8F4}
html:has(body[data-dsh-sparxie][data-sparxie-skin="on"][data-dsh-sparxie="night"]){background:#14111B}

/* ---- 画布级容器显式透明 ----
   DSH NEXT 把 bg-layer-1 铺到了比以前更大的面上（整页/整列），
   同一份半透明白在新版就会"白一层"。这里把画布级容器清空，
   玻璃只留给我们自己点名的面板；:where() 把特异性压到 0，不抢组件自己的底色。 */
body[data-dsh-sparxie][data-sparxie-skin="on"] :where(#root, #app, main, [data-ds-app], [data-ds-shell], [data-slot="conversation"], [data-slot="main"], [data-slot="workspace"]) {
  background-color: transparent;
}

/* ---- 背景层：body 的真实子元素，fixed + z-index:-1 ---- */
body[data-dsh-sparxie] .spk-bg{
  display:block;
  position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;
  background:radial-gradient(1100px 760px at 12% -6%,rgba(255,196,226,.55),rgba(255,196,226,0) 62%),
             radial-gradient(900px 700px at 88% 4%,rgba(214,190,255,.45),rgba(214,190,255,0) 60%),
             linear-gradient(158deg,#fff8fc 0%,#fdf3ec 40%,#f7f0f6 100%);
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-bg{
  background:radial-gradient(1000px 720px at 14% -8%,rgba(150,72,124,.5),rgba(150,72,124,0) 62%),
             radial-gradient(880px 680px at 86% 2%,rgba(104,86,168,.45),rgba(104,86,168,0) 60%),
             linear-gradient(158deg,#1b1520 0%,#181420 46%,#12101a 100%);
}
body[data-dsh-sparxie][data-spk-bg="off"] :is(.spk-bg-veil,.spk-bg-read){display:none}
body[data-dsh-sparxie] .spk-bg-img{
  position:absolute;inset:0;background-position:var(--spk-focus-x,50%) var(--spk-focus-y,50%);
  background-size:cover;background-repeat:no-repeat;
  transform:scale(var(--spk-bg-zoom,1));
  transform-origin:var(--spk-focus-x,50%) var(--spk-focus-y,50%);
  opacity:0;transition:opacity var(--spk-motion-slow,1100ms) ease;
}
/* 「完整」适配：整张图都露出来，多出来的地方由渐变底填 */
body[data-dsh-sparxie][data-spk-fit="contain"] .spk-bg-img{background-size:contain}
body[data-dsh-sparxie] .spk-bg-img[data-active="1"]{opacity:1}
/* 阅读衬底：从侧栏右边缘起，把正文那一侧压暗/压亮，人物一侧保持通透。
   强度 = 色纱档位 × 阅读衬底滑杆，两层互相独立。 */
body[data-dsh-sparxie] .spk-bg-read{
  position:absolute;inset:0;pointer-events:none;
  background:linear-gradient(90deg,
    rgba(255,250,246,calc(var(--spk-dim-light,.42) * var(--spk-read-strength,.5) * 1.15)) 0%,
    rgba(255,250,246,calc(var(--spk-dim-light,.42) * var(--spk-read-strength,.5) * .78)) 34%,
    rgba(255,250,246,calc(var(--spk-dim-light,.42) * var(--spk-read-strength,.5) * .34)) 62%,
    rgba(255,250,246,0) 84%);
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-bg-read{
  background:linear-gradient(90deg,
    rgba(16,13,21,calc(var(--spk-dim-dark,.5) * var(--spk-read-strength,.5) * 1.25)) 0%,
    rgba(16,13,21,calc(var(--spk-dim-dark,.5) * var(--spk-read-strength,.5) * .82)) 34%,
    rgba(16,13,21,calc(var(--spk-dim-dark,.5) * var(--spk-read-strength,.5) * .38)) 62%,
    rgba(16,13,21,0) 84%);
}
@media (prefers-reduced-motion:reduce){body[data-dsh-sparxie] .spk-bg-img{transition:none}}
/* 色纱：浓度分白昼/长夜两档。CSS 按 color-scheme 各取一个，JS 不必订阅主题变化。 */
body[data-dsh-sparxie] .spk-bg-veil{
  position:absolute;inset:0;
  background:radial-gradient(1200px 800px at 12% -6%,rgba(255,196,226,calc(var(--spk-dim-light,.45) * .5)),rgba(255,196,226,0) 62%),
             radial-gradient(900px 700px at 88% 4%,rgba(206,190,255,calc(var(--spk-dim-light,.45) * .4)),rgba(206,190,255,0) 60%),
             rgba(255,250,246,var(--spk-dim-light,.45));
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-bg-veil{
  background:radial-gradient(1000px 720px at 14% -8%,rgba(150,72,124,calc(var(--spk-dim-dark,.45) * .5)),rgba(150,72,124,0) 62%),
             radial-gradient(880px 680px at 86% 2%,rgba(104,86,168,calc(var(--spk-dim-dark,.45) * .45)),rgba(104,86,168,0) 60%),
             rgba(20,17,27,var(--spk-dim-dark,.45));
}

/* ---- 侧栏立绘：底部对齐塞进侧栏那片空白。
       宽度由 JS 实测 [data-slot="sidebar"] 后写进 --spk-side-w；
       侧栏收成窄条时置 data-spk-side="narrow" 自动隐藏。 ---- */
body[data-dsh-sparxie] .spk-side-figure{
  position:fixed;left:0;bottom:calc(var(--spk-foot-inset,96px) + var(--spk-figure-inset,0px) + 4px);z-index:0;pointer-events:none;
  width:var(--spk-side-w,260px);
  height:min(62vh,460px);
  background:var(--spk-figure-url) bottom center/contain no-repeat;
  transform:scale(var(--spk-figure-scale,1));transform-origin:bottom center;
  transition:opacity 300ms ease,transform 180ms ease;
  opacity:var(--spk-figure-o,.62);
  -webkit-mask-image:linear-gradient(180deg,transparent 0%,#000 18%,#000 100%);
  mask-image:linear-gradient(180deg,transparent 0%,#000 18%,#000 100%);
  filter:drop-shadow(0 6px 18px rgba(60,40,50,.10));
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-side-figure{
  filter:drop-shadow(0 6px 22px rgba(0,0,0,.45)) brightness(1.06);
}
body[data-dsh-sparxie][data-spk-figure="off"] .spk-side-figure,
body[data-dsh-sparxie][data-spk-side="narrow"] .spk-side-figure,
body[data-dsh-sparxie][data-spk-figure="off"] .spk-side-shade,
body[data-dsh-sparxie][data-spk-side="narrow"] .spk-side-shade{display:none}
/* 落点：脚下一团极淡的椭圆阴影，让立绘"站"在侧栏底边上，而不是被窗口裁掉 */
body[data-dsh-sparxie] .spk-side-figure::after{
  content:"";position:absolute;left:6%;right:6%;bottom:-4px;height:28px;
  background:radial-gradient(50% 50% at 50% 50%,rgba(58,38,48,.26),rgba(58,38,48,0) 72%);
  filter:blur(3px);
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-side-figure::after{
  background:radial-gradient(50% 50% at 50% 50%,rgba(0,0,0,.5),rgba(0,0,0,0) 72%);
}
/* 侧栏底部的渐隐：把立绘的下沿化进背景，避免硬切的横线 */
body[data-dsh-sparxie] .spk-side-shade{
  position:fixed;left:0;bottom:0;z-index:0;pointer-events:none;
  width:var(--spk-side-w,260px);height:64px;
  background:linear-gradient(180deg,rgba(247,242,237,0),rgba(247,242,237,.55));
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-side-shade{
  background:linear-gradient(180deg,rgba(23,20,30,0),rgba(23,20,30,.6));
}

/* ---- 「预览版」徽章：用和狐面徽记同款的玫瑰色花枝 ---- */
body[data-dsh-sparxie] [class*="previewBadge"]{
  display:inline-flex;align-items:center;justify-content:center;
  font-size:0;padding:3px 5px;line-height:0;
  border-color:color-mix(in srgb, var(--spk-sprig-color) 42%, transparent);
  background:color-mix(in srgb, var(--spk-sprig-color) 14%, transparent);
  color:var(--spk-sprig-color);
}
body[data-dsh-sparxie] [class*="previewBadge"]::after{
  content:"";display:block;width:25px;height:16px;
  background-color:currentColor;
  -webkit-mask:var(--spk-badge-sprig) center/contain no-repeat;
  mask:var(--spk-badge-sprig) center/contain no-repeat;
}

/* ---- 欢迎页那句话：宿主把它渲染成 titleGroup 里一个没有 class 的 span（26px/500）。
       注意：本段整体在 JS 模板字符串内，注释里不能出现反引号，否则会提前闭合字符串。 ---- */
/* 书法字体：霞鹜文楷（OFL）的 10 字形子集，2.6 KB，由 Host 路由出图。
   缺字（用户改了文案）会按 CSS 字体栈逐字回落，不会变豆腐块。 */
body[data-dsh-sparxie][data-spk-headline="on"] [class*="titleGroup"] > span:first-child{font-size:0}
body[data-dsh-sparxie][data-spk-headline="on"] [class*="titleGroup"] > span:first-child::after{
  content:var(--spk-headline, "去找到你自己吧……");
  font-family:"KaiTi","STKaiti","KaiTi","Songti SC",serif;
  font-size:29px;font-weight:400;line-height:38px;letter-spacing:.06em;
  max-width:18em;
  color:var(--dsw-alias-label-primary,#181319);
  text-shadow:0 1px 2px rgba(255,255,255,.55);
}
body[data-dsh-sparxie][data-spk-headline="on"][data-dsh-sparxie="night"] [class*="titleGroup"] > span:first-child::after{
  text-shadow:0 1px 3px rgba(10,8,14,.6);
}
@media (max-width:1100px){
  body[data-dsh-sparxie][data-spk-headline="on"] [class*="titleGroup"] > span:first-child::after{
    font-size:26px;line-height:34px;letter-spacing:.05em;
  }
}

/* ---- 落款印章 + 四角金线：都在 shell.overlay 里，纯装饰、不吃指针 ---- */
body[data-dsh-sparxie] .spk-ornament{display:block;position:fixed;inset:0;pointer-events:none;z-index:0}
body[data-dsh-sparxie][data-spk-seal="off"] .spk-seal,
body[data-dsh-sparxie][data-spk-frame="off"] .spk-frame{display:none}
/* 落款：左下角（避开右下角的小鲸鱼挂件），中文在上、英文在下，中间一条细金线。
   左边距跟着实测的侧栏宽度走，所以它落在正文列的左边缘，不压侧栏底部的按钮。
   两个签名都是「白 RGB + alpha」的蒙版：形状由文件给、颜色由主题给，
   于是浅色/深色共用同一份素材，金色装饰也不会被吃掉。 */
body[data-dsh-sparxie] .spk-seal{
  position:absolute;left:calc(var(--spk-side-w,260px) + var(--spk-gap-4,34px));bottom:var(--spk-gap-4,34px);
  display:flex;flex-direction:column;align-items:center;
  gap:var(--spk-gap-1);opacity:var(--spk-o-firm);
}
body[data-dsh-sparxie] .spk-sig{position:relative;display:block}
body[data-dsh-sparxie] .spk-sig-size{display:block;width:100%;height:auto;visibility:hidden}
body[data-dsh-sparxie] .spk-sig-layer{
  position:absolute;inset:0;
  -webkit-mask-position:center;mask-position:center;
  -webkit-mask-size:100% 100%;mask-size:100% 100%;
  -webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;
  background-color:var(--dsw-alias-label-secondary,#3F363F);
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-sig-layer{background-color:#EDE6EE}
body[data-dsh-sparxie] .spk-sig-layer--gold{background-color:var(--dsw-alias-state-warn-primary,#B08234)}
/* 分隔线只到中文宽度的 64%，居中——比通栏更像落款的分行，而不是表格的边框 */
body[data-dsh-sparxie] .spk-seal-rule{
  width:56%;height:1px;
  background:color-mix(in srgb, var(--dsw-alias-state-warn-primary,#B08234) 55%, transparent);
}
/* 狐面徽记压在「假面放送室」中线上 */
body[data-dsh-sparxie] .spk-seal-mark{
  width:auto;display:flex;align-items:center;justify-content:center;
  color:var(--dsw-alias-label-secondary,#3F363F);opacity:var(--spk-o-firm);
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-seal-mark{color:#EDE6EE}
body[data-dsh-sparxie] .spk-seal-text{
  writing-mode:vertical-rl;text-orientation:upright;
  font-family:"Noto Serif SC","Songti SC","Source Han Serif SC",serif;
  font-size:13px;letter-spacing:.34em;line-height:1;
  color:var(--dsw-alias-label-secondary,#3F363F);
  padding:11px 7px;border:1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary,#B08234) 45%, transparent);
}
/* 四角金线：双线 + 角钉。单线太像边界框，双线才有装裱的意味。 */
body[data-dsh-sparxie] .spk-frame{
  position:absolute;inset:var(--spk-gap-2);
  opacity:var(--spk-o-ghost);color:var(--dsw-alias-state-warn-primary,#B08234);
}
body[data-dsh-sparxie] .spk-frame svg{position:absolute;width:40px;height:40px}
body[data-dsh-sparxie] .spk-frame svg:nth-child(1){top:0;left:0}
body[data-dsh-sparxie] .spk-frame svg:nth-child(2){top:0;right:0;transform:scaleX(-1)}
body[data-dsh-sparxie] .spk-frame svg:nth-child(3){bottom:0;right:0;transform:scale(-1)}
body[data-dsh-sparxie] .spk-frame svg:nth-child(4){bottom:0;left:0;transform:scaleY(-1)}
@media (max-width:900px){
  body[data-dsh-sparxie] .spk-seal{display:none}
  body[data-dsh-sparxie] .spk-frame{display:none}
}

/* ---- 粒子：跟着背景层走，在内容之下，不再盖字 ---- */
body[data-dsh-sparxie] .spk-petals{position:absolute;inset:0;display:block}
body[data-dsh-sparxie] .spk-petal{
  position:absolute;top:-12vh;width:30px;height:30px;opacity:0;
  background:linear-gradient(140deg,#FFF1E8 7%,#D99BAD 47%,#724251 112%);
  animation:spk-fall linear infinite;will-change:transform,opacity;
  filter:blur(var(--spk-petal-blur,0));
  -webkit-mask:${PETAL} center/contain no-repeat;mask:${PETAL} center/contain no-repeat;
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-petal{
  background:linear-gradient(140deg,#FFF6EB 8%,#EDB6CE 50%,#A86C94 112%);
}
@keyframes spk-fall{
  0%{transform:translate3d(0,0,0) rotate(-24deg) scaleX(.86);opacity:0}
  14%{opacity:var(--spk-petal-o,.4)}
  32%{transform:translate3d(calc(var(--spk-petal-drift,60px) * .65),41vh,0) rotate(calc(var(--spk-petal-spin,340deg) * .34)) scaleX(.63)}
  66%{transform:translate3d(calc(var(--spk-petal-drift,60px) * .3),85vh,0) rotate(calc(var(--spk-petal-spin,340deg) * .65)) scaleX(1)}
  85%{opacity:var(--spk-petal-o,.4)}
  100%{transform:translate3d(var(--spk-petal-drift,60px),132vh,0) rotate(var(--spk-petal-spin,340deg)) scaleX(.8);opacity:0}
}
/* 三档景深：近（大、清晰、快）、中（略虚）、远（小、虚、慢）。
   之前 14 片每片都不同，看着是噪声；分档之后才有纵深。 */
body[data-dsh-sparxie] .spk-petal:nth-child(1){left:6%;--spk-petal-drift:70px;--spk-petal-spin:280deg;--spk-petal-o:.40;animation-duration:21s;animation-delay:-2s;width:40px;height:40px}
body[data-dsh-sparxie] .spk-petal:nth-child(2){left:31%;--spk-petal-drift:-60px;--spk-petal-spin:-320deg;--spk-petal-o:.40;animation-duration:23s;animation-delay:-13s;width:44px;height:44px}
body[data-dsh-sparxie] .spk-petal:nth-child(3){left:62%;--spk-petal-drift:90px;--spk-petal-spin:360deg;--spk-petal-o:.40;animation-duration:20s;animation-delay:-7s;width:38px;height:38px}
body[data-dsh-sparxie] .spk-petal:nth-child(4){left:12%;--spk-petal-drift:-80px;--spk-petal-spin:-260deg;--spk-petal-o:.28;--spk-petal-blur:.3px;animation-duration:27s;animation-delay:-4s;width:28px;height:28px}
body[data-dsh-sparxie] .spk-petal:nth-child(5){left:24%;--spk-petal-drift:55px;--spk-petal-spin:300deg;--spk-petal-o:.28;--spk-petal-blur:.3px;animation-duration:29s;animation-delay:-19s;width:26px;height:26px}
body[data-dsh-sparxie] .spk-petal:nth-child(6){left:43%;--spk-petal-drift:-110px;--spk-petal-spin:-380deg;--spk-petal-o:.28;--spk-petal-blur:.3px;animation-duration:26s;animation-delay:-12s;width:30px;height:30px}
body[data-dsh-sparxie] .spk-petal:nth-child(7){left:71%;--spk-petal-drift:60px;--spk-petal-spin:340deg;--spk-petal-o:.28;--spk-petal-blur:.3px;animation-duration:31s;animation-delay:-6s;width:24px;height:24px}
body[data-dsh-sparxie] .spk-petal:nth-child(8){left:86%;--spk-petal-drift:-45px;--spk-petal-spin:-300deg;--spk-petal-o:.28;--spk-petal-blur:.3px;animation-duration:28s;animation-delay:-21s;width:27px;height:27px}
body[data-dsh-sparxie] .spk-petal:nth-child(9){left:3%;--spk-petal-drift:100px;--spk-petal-spin:400deg;--spk-petal-o:.18;--spk-petal-blur:.8px;animation-duration:36s;animation-delay:-3s;width:16px;height:16px}
body[data-dsh-sparxie] .spk-petal:nth-child(10){left:18%;--spk-petal-drift:-40px;--spk-petal-spin:-280deg;--spk-petal-o:.18;--spk-petal-blur:.8px;animation-duration:38s;animation-delay:-17s;width:18px;height:18px}
body[data-dsh-sparxie] .spk-petal:nth-child(11){left:37%;--spk-petal-drift:80px;--spk-petal-spin:320deg;--spk-petal-o:.18;--spk-petal-blur:.8px;animation-duration:34s;animation-delay:-8s;width:14px;height:14px}
body[data-dsh-sparxie] .spk-petal:nth-child(12){left:55%;--spk-petal-drift:-70px;--spk-petal-spin:-360deg;--spk-petal-o:.18;--spk-petal-blur:.8px;animation-duration:40s;animation-delay:-14s;width:17px;height:17px}
body[data-dsh-sparxie] .spk-petal:nth-child(13){left:78%;--spk-petal-drift:50px;--spk-petal-spin:300deg;--spk-petal-o:.18;--spk-petal-blur:.8px;animation-duration:37s;animation-delay:-24s;width:15px;height:15px}
body[data-dsh-sparxie] .spk-petal:nth-child(14){left:93%;--spk-petal-drift:-90px;--spk-petal-spin:-420deg;--spk-petal-o:.18;--spk-petal-blur:.8px;animation-duration:42s;animation-delay:-27s;width:16px;height:16px}
@media (prefers-reduced-motion:reduce){body[data-dsh-sparxie] .spk-petal{display:none}}

/* 金线随欢迎徽记落定，光晕只展开一次。输入框始终保留可见焦点。 */
body[data-dsh-sparxie] [data-composer-card]:focus-within{
  outline:1px solid color-mix(in srgb,var(--spk-accent) 62%,transparent);
  outline-offset:1px;
}
@media (prefers-reduced-motion:no-preference){
  body[data-dsh-sparxie][data-spk-frame="on"] .spk-frame{
    animation:spk-frame-in 950ms cubic-bezier(.2,.7,.3,1) both;
  }
  body[data-dsh-sparxie][data-spk-hero="on"] .spk-hero-crown{
    animation:spk-crown-in 580ms cubic-bezier(.2,.7,.3,1) both;
  }
  body[data-dsh-sparxie][data-spk-hero="on"] .spk-hero-sprig{
    animation:spk-sprig-in 790ms 130ms cubic-bezier(.2,.7,.3,1) both;
  }
  body[data-dsh-sparxie][data-spk-hero="on"] .spk-hero::before{
    animation:spk-halo-in 1000ms ease-out both;
  }
  body[data-dsh-sparxie] [data-composer-card]{
    transition:outline-color var(--spk-motion-normal) ease,outline-offset var(--spk-motion-normal) ease;
  }
  body[data-dsh-sparxie] [data-composer-card]:focus-within{outline-offset:3px}
}
body[data-dsh-sparxie][data-spk-paused] .spk-petal{animation-play-state:paused}
@keyframes spk-frame-in{
  from{opacity:0;scale:1.025}
  to{opacity:var(--spk-o-ghost);scale:1}
}
@keyframes spk-crown-in{
  from{opacity:0;transform:translateY(5px)}
  to{opacity:1;transform:translateY(0)}
}
@keyframes spk-sprig-in{
  from{opacity:0;clip-path:inset(0 98% 0 0)}
  to{opacity:1;clip-path:inset(0)}
}
@keyframes spk-halo-in{
  from{opacity:0;scale:.8}
  to{opacity:.85;scale:1}
}

/* ---- 毛玻璃：只给大面板。
       对话列与 shell.overlay 宿主一律不加 —— 它们成为 fixed 后代的包含块时，
       输入框、发送键的 Tooltip 会闪。 ---- */
body[data-dsh-sparxie][data-sparxie-skin="on"] [data-slot="sidebar"],
body[data-dsh-sparxie][data-sparxie-skin="on"] [data-slot="sidebar.settings"],
body[data-dsh-sparxie][data-sparxie-skin="on"] [data-dockkit-pane],
body[data-dsh-sparxie][data-sparxie-skin="on"] [data-dockkit-float],
body[data-dsh-sparxie][data-sparxie-skin="on"] [role="dialog"],
body[data-dsh-sparxie][data-sparxie-skin="on"] [data-shell-overlay] > *{
  -webkit-backdrop-filter:blur(var(--spk-glass-blur,16px)) saturate(var(--spk-glass-sat,160%));
  backdrop-filter:blur(var(--spk-glass-blur,16px)) saturate(var(--spk-glass-sat,160%));
}

/* ---- 正文可读性：给字加一圈光晕，而不是把图调淡 ----
       只落在真正的文字块上；代码块自带底色，不受影响。 */
body[data-dsh-sparxie][data-spk-bg="on"][data-sparxie-skin="on"]{--dsw-specific-bubble:rgba(255,255,255,.78)}
body[data-dsh-sparxie][data-spk-bg="on"][data-sparxie-skin="on"][data-dsh-sparxie="night"]{--dsw-specific-bubble:rgba(66,44,62,.74)}
body[data-dsh-sparxie][data-spk-bg="on"] [data-conversation-scroll] :is(p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th){
  text-shadow:0 1px 2px rgba(255,255,255,calc(var(--spk-halo,.8) * .92)),0 0 10px rgba(255,250,246,calc(var(--spk-halo,.8) * .75));
}
body[data-dsh-sparxie][data-spk-bg="on"][data-dsh-sparxie="night"] [data-conversation-scroll] :is(p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th){
  text-shadow:0 1px 2px rgba(12,8,16,calc(var(--spk-halo,.8) * .9)),0 0 10px rgba(20,17,27,calc(var(--spk-halo,.8) * .7));
}

/* ---- 徽记 ---- */
body[data-dsh-sparxie] .spk-mark{display:flex;align-items:center;justify-content:center;color:currentColor}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-mark{color:#EDE6EE}
body[data-dsh-sparxie][data-spk-crown="off"] .spk-mark,
body[data-dsh-sparxie][data-spk-hero="off"] .spk-hero{display:none}
body[data-dsh-sparxie] .spk-hero{
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  color:var(--dsw-alias-state-warn-primary);
}
/* 欢迎页的狐面徽记：亮色下取墨色（"狐面徽记"就该是黑的），暗色下反白，
   否则在深底上会看不见。 */
body[data-dsh-sparxie] .spk-hero-crown{
  display:flex;align-items:center;justify-content:center;
  color:var(--dsw-alias-label-secondary,#3F363F);
}
body[data-dsh-sparxie][data-dsh-sparxie="night"] .spk-hero-crown{color:#EDE6EE}
body[data-dsh-sparxie] .spk-hero{
  position:relative;width:110px;height:84px;isolation:isolate;
}
body[data-dsh-sparxie] .spk-hero::before{
  content:"";position:absolute;inset:9px 23px;border-radius:50%;
  background:radial-gradient(ellipse,rgba(205,156,118,.35),transparent 71%);
  border:1px solid color-mix(in srgb,currentColor 32%,transparent);z-index:-1;
}
body[data-dsh-sparxie] .spk-hero-crown svg{filter:drop-shadow(0 3px 8px rgba(96,58,62,.27))}
body[data-dsh-sparxie] .spk-hero-sprig{
  position:absolute;left:21px;top:26px;width:83px;height:47px;pointer-events:none;
  background-color:var(--spk-sprig-color);
  -webkit-mask:var(--spk-hero-sprig) center/contain no-repeat;
  mask:var(--spk-hero-sprig) center/contain no-repeat;
}

/* ---- 设置页：自带一套 --spk-* 语义层，所有 var 都带兜底 ---- */
.spk-page{display:flex;flex-direction:column;gap:12px;padding:2px 0 28px}
body:not([data-dsh-sparxie]) .spk-page{color:var(--spk-text-primary)}
.spk-page .spk-preview{
  position:relative;isolation:isolate;display:grid;align-content:end;min-height:168px;overflow:hidden;
  padding:clamp(16px,4vw,26px);border:1px solid var(--spk-border);border-radius:20px;
  background:radial-gradient(ellipse at 90% 0%,#ebc8d0,transparent 66%),linear-gradient(135deg,#fbefe8,#f7e5df);
}
body[data-dsh-sparxie="night"] .spk-page .spk-preview{
  background:radial-gradient(ellipse at 90% 0%,#57394e,transparent 70%),linear-gradient(135deg,#241a2a,#3b2843);
}
.spk-page .spk-preview-art{position:absolute;inset:0;z-index:-2;background-repeat:no-repeat}
.spk-page .spk-preview::after{
  content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
  background:linear-gradient(90deg,rgba(255,246,241,.95),rgba(255,246,241,.64) 43%,transparent 94%);
  opacity:calc(.58 + var(--spk-dim-light,.12) * .42 + var(--spk-read-strength,.25) * .27);
}
body[data-dsh-sparxie="night"] .spk-page .spk-preview::after{
  background:linear-gradient(90deg,rgba(29,19,32,.98),rgba(29,19,32,.76) 43%,transparent 94%);
  opacity:calc(.68 + var(--spk-dim-dark,.18) * .32 + var(--spk-read-strength,.25) * .22);
}
.spk-page .spk-preview-copy{
  justify-self:start;max-width:min(34ch,100%);padding:10px 13px;border:1px solid var(--spk-border);
  border-radius:12px;background:#fff6f1;color:#301f2c;overflow-wrap:anywhere;
}
body[data-dsh-sparxie="night"] .spk-page .spk-preview-copy{background:#2a1f30;color:#fff4f4}
.spk-page .spk-preview-title{margin:0;font-size:clamp(18px,4vw,25px);line-height:1.25;font-weight:650}
.spk-page .spk-preview-detail{margin-top:5px;font-size:12px;opacity:.86}
.spk-page .spk-presets{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.spk-page .spk-presets .spk-btn{text-align:left;display:grid;gap:3px;padding:10px;min-height:58px}
.spk-page .spk-preset-label{font-weight:650}
.spk-page .spk-presets .spk-btn[data-on="1"]{background:#f6e5e9;color:#63384c}
body[data-dsh-sparxie="night"] .spk-page .spk-presets .spk-btn[data-on="1"]{background:#50354b;color:#ffe2ec}
@media(max-width:360px){.spk-page .spk-presets{grid-template-columns:1fr}}
.spk-page .spk-section{
  border:1px solid var(--spk-border);border-radius:var(--spk-radius-surface,16px);
  background:var(--spk-surface);overflow:hidden;
}
.spk-page .spk-section>summary{padding:13px 15px;font-size:14px;font-weight:600;cursor:pointer;color:var(--spk-text-primary)}
.spk-page .spk-section>summary:focus-visible{outline:2px solid var(--spk-accent);outline-offset:-3px}
.spk-page .spk-section>.spk-card{border:0;border-top:1px solid var(--spk-border);border-radius:0;background:none}
.spk-page .spk-file-action{position:relative}
.spk-page .spk-file-action:focus-within{box-shadow:var(--spk-focus-ring)}
.spk-page .spk-file-action input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}
.spk-page .spk-thumb:focus-within{border-color:var(--spk-accent)}
.spk-page .spk-page img{max-width:100%}
.spk-page .spk-card{
  background:var(--spk-surface,rgba(255,253,251,.72));
  border:1px solid var(--spk-border,rgba(43,30,36,.12));
  border-radius:var(--spk-radius-surface,16px);
  padding:14px 16px;display:flex;flex-direction:column;gap:10px;
}
.spk-page .spk-card-title{font-size:12px;font-weight:600;letter-spacing:.04em;color:var(--spk-text-tertiary,#6B6169)}
.spk-page .spk-row{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:34px}
.spk-page .spk-col{display:flex;flex-direction:column;gap:4px;min-width:0}
.spk-page .spk-label{font-size:13px;color:var(--spk-text-primary,#181319)}
.spk-page .spk-hint{font-size:11.5px;line-height:1.5;color:var(--spk-text-tertiary,#6B6169)}
/* ---- 开屏动画：一次性全屏层，点击/按键即跳过 ---- */
body[data-dsh-sparxie] .spk-opening{
  position:fixed;inset:0;z-index:2147483000;cursor:pointer;
  background:#14111B center/cover no-repeat;
  opacity:1;
  /* 退场时长由 JS 按"自然播完 / 手动跳过"分别写入 */
  transition:opacity var(--spk-opening-fade,1800ms) ease;
}
body[data-dsh-sparxie] .spk-opening[data-out="1"]{opacity:0}
body[data-dsh-sparxie] .spk-opening-video{
  width:100%;height:100%;object-fit:cover;display:block;
  opacity:0;transition:opacity 500ms ease;
}
body[data-dsh-sparxie] .spk-opening[data-ready="1"] .spk-opening-video{opacity:1}
@media (prefers-reduced-motion:reduce){body[data-dsh-sparxie] .spk-opening{display:none}}

.spk-page .spk-switch{
  flex:none;width:42px;height:23px;border-radius:999px;border:1px solid var(--spk-border-strong,rgba(43,30,36,.26));
  background:var(--spk-surface-hover,rgba(122,78,92,.09));position:relative;cursor:pointer;
  transition:background var(--spk-motion-fast,120ms) ease,border-color var(--spk-motion-fast,120ms) ease;
}
.spk-page .spk-switch::after{
  content:"";position:absolute;top:2px;left:2px;width:17px;height:17px;border-radius:999px;
  background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform var(--spk-motion-fast,120ms) ease;
}
.spk-page .spk-switch[aria-checked="true"]{background:var(--spk-accent,#7A4E5C);border-color:var(--spk-accent,#7A4E5C)}
.spk-page .spk-switch[aria-checked="true"]::after{transform:translateX(19px)}
.spk-page .spk-switch:focus-visible{outline:none;box-shadow:var(--spk-focus-ring,0 0 0 2px rgba(122,78,92,.45))}
.spk-page .spk-range{display:grid;gap:4px;padding:7px 0}
.spk-page .spk-range + .spk-range{border-top:1px solid var(--spk-border)}
.spk-page .spk-range-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.spk-page .spk-range-head .spk-label{font-weight:600}
.spk-page .spk-slider{display:block;box-sizing:border-box;width:100%;min-width:0;height:22px;margin:0;accent-color:var(--spk-accent,#7A4E5C);cursor:pointer}
.spk-page .spk-slider:focus-visible{outline:2px solid var(--spk-accent);outline-offset:2px;border-radius:8px}
.spk-page .spk-value{flex:none;font-size:12px;font-variant-numeric:tabular-nums;color:var(--spk-text-secondary,#3F363F)}
.spk-page .spk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px}
.spk-page .spk-thumb{
  position:relative;aspect-ratio:16/10;border-radius:12px;overflow:hidden;padding:0;cursor:pointer;
  border:2px solid transparent;background:var(--spk-surface-hover,rgba(122,78,92,.09));
  transition:border-color var(--spk-motion-fast,120ms) ease,transform var(--spk-motion-fast,120ms) ease;
}
.spk-page .spk-thumb-pick{
  display:block;width:100%;height:100%;padding:0;border:0;background:none;cursor:pointer;
}
.spk-page .spk-thumb-pick:focus-visible{outline:none;box-shadow:var(--spk-focus-ring,0 0 0 2px rgba(122,78,92,.45))}
.spk-page .spk-thumb-del{
  position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:999px;cursor:pointer;
  border:1px solid rgba(255,255,255,.5);background:rgba(20,16,24,.55);color:#fff;
  font-size:14px;line-height:1;display:flex;align-items:center;justify-content:center;
}
.spk-page .spk-thumb-del:hover{background:rgba(142,59,74,.85)}
.spk-page .spk-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.spk-page .spk-thumb:hover{transform:translateY(-1px)}
.spk-page .spk-thumb[data-selected="1"]{border-color:var(--spk-accent,#7A4E5C)}
/* 立绘是透明底的，缩略图里用浅底 + contain，别被 cover 裁掉手脚 */
.spk-page .spk-grid--figure{grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}
.spk-page .spk-grid--figure .spk-thumb{aspect-ratio:3/4}
.spk-page .spk-grid--figure .spk-thumb-pick{
  background:
    linear-gradient(0deg,var(--spk-surface-hover,rgba(122,78,92,.09)),var(--spk-surface-hover,rgba(122,78,92,.09)));
}
.spk-page .spk-grid--figure .spk-thumb img{object-fit:contain}
.spk-page .spk-thumb:focus-visible{outline:none;box-shadow:var(--spk-focus-ring,0 0 0 2px rgba(122,78,92,.45))}
.spk-page .spk-thumb-name{
  position:absolute;left:0;right:0;bottom:0;padding:4px 8px;font-size:11px;text-align:left;
  color:#fff;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.55));
}
.spk-page .spk-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.spk-page .spk-figure-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:2px}
.spk-page .spk-file-hidden{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
.spk-page .spk-input{
  width:100%;box-sizing:border-box;padding:8px 11px;font:inherit;font-size:13px;
  border-radius:var(--spk-radius-control,10px);
  border:1px solid var(--spk-border-strong,rgba(43,30,36,.26));
  background:var(--spk-surface,rgba(255,253,251,.72));color:var(--spk-text-primary,#181319);
}
.spk-page .spk-input:focus-visible{outline:none;box-shadow:var(--spk-focus-ring,0 0 0 2px rgba(122,78,92,.45))}
.spk-page .spk-status{font-size:11.5px;line-height:1.5}
/* 「检查遮挡层」的结果：等宽、可滚动、不占满整页 */
.spk-page .spk-probe{
  margin-top:8px;padding:8px 10px;border-radius:var(--spk-radius-control,10px);
  border:1px solid var(--spk-border,rgba(43,30,36,.12));
  background:var(--spk-surface,rgba(255,253,251,.72));
  max-height:180px;overflow:auto;display:flex;flex-direction:column;gap:4px;
}
.spk-page .spk-probe-line{
  font-family:ui-monospace,Consolas,monospace;font-size:11px;line-height:1.45;
  color:var(--spk-text-secondary,#3F363F);white-space:pre-wrap;word-break:break-all;
}
.spk-page .spk-status[data-state="ok"]{color:var(--dsw-alias-state-success-primary,#4E7A5F)}
.spk-page .spk-status[data-state="busy"]{color:var(--spk-text-tertiary,#6B6169)}
.spk-page .spk-status[data-state="error"]{color:var(--dsw-alias-state-error-primary,#A8434F)}
.spk-page .spk-btn{
  padding:7px 13px;border-radius:var(--spk-radius-control,10px);font-size:12.5px;cursor:pointer;
  border:1px solid var(--spk-border-strong,rgba(43,30,36,.26));
  background:var(--spk-surface,rgba(255,253,251,.72));color:var(--spk-text-primary,#181319);
  transition:background var(--spk-motion-fast,120ms) ease;
}
.spk-page .spk-btn:hover{background:var(--spk-surface-hover,rgba(122,78,92,.09))}
.spk-page .spk-btn[data-on="1"]{
  border-color:var(--spk-accent,#7A4E5C);
  background:color-mix(in srgb, var(--spk-accent,#7A4E5C) 14%, transparent);
  color:var(--spk-accent,#7A4E5C);
}
.spk-page .spk-btn:focus-visible{outline:none;box-shadow:var(--spk-focus-ring,0 0 0 2px rgba(122,78,92,.45))}
@media (hover:none){.spk-page .spk-btn{padding:10px 14px}}
html:has(body[data-dsh-sparxie]){background:#f7eef6}
html:has(body[data-dsh-sparxie="night"]){background:#18101e}
body[data-dsh-sparxie][data-sparxie-skin="on"][data-dsh-sparxie]{
  color-scheme:light;
  isolation:isolate;
  --rx-label:#271f3c;
  --rx-secondary:#493e5b;
  --rx-muted:#635570;
  --rx-brand:#874267;
  --rx-on-brand:#fff8fc;
  --rx-brand-hover:#713451;
  --rx-link:#76345c;
  --rx-border:rgba(84,41,91,.18);
  --rx-hover:rgba(133,68,116,.10);
  --rx-sidebar:rgba(255,248,254,.57);
  --rx-glass:rgba(255,250,255,.68);
  --rx-panel:#fdf8fe;
  --rx-layer:#f0e5f5;
  --rx-control:#f4eef7;
  --rx-line:rgba(124,81,134,.34);
  --rx-glow:rgba(255,255,255,.84);
  --rx-error:#a33654;
  --rx-warn:#805315;
  --rx-success:#23665a;
  --dsw-alias-bg-base:transparent;
  --dsw-alias-bg-layer-1:color-mix(in srgb,var(--rx-glass) calc(100% * var(--spk-alpha-scale)),transparent);
  --dsw-alias-bg-layer-2:var(--rx-layer);
  --dsw-alias-bg-layer-3:var(--rx-panel);
  --dsw-alias-bg-overlay:var(--rx-panel);
  /* DSH setting selectors, active appearance tiles and plugin chips share this surface. */
  --dsw-alias-bg-module-platform:var(--rx-control);
  --dsw-alias-label-primary:var(--rx-label);
  --dsw-alias-label-secondary:var(--rx-secondary);
  --dsw-alias-label-tertiary:var(--rx-muted);
  --dsw-alias-label-primary-foreground:var(--rx-on-brand);
  --dsw-alias-border-l1:var(--rx-border);
  --dsw-alias-border-l2:var(--rx-border);
  --dsw-alias-border-l3:var(--rx-line);
  --dsw-alias-border-l4:var(--rx-line);
  --dsw-alias-border-selected:var(--rx-brand);
  --dsw-alias-brand-primary:var(--rx-brand);
  --dsw-alias-brand-text:var(--rx-on-brand);
  --dsw-alias-button-info-fill:var(--rx-brand);
  --dsw-alias-button-info-hover:var(--rx-brand-hover);
  --dsw-alias-button-primary-fill:var(--rx-brand);
  --dsw-alias-button-primary-hover:var(--rx-brand-hover);
  --dsw-alias-link:var(--rx-link);
  --dsw-alias-interactive-bg-hover:var(--rx-hover);
  --dsw-alias-settings-card-fill:var(--rx-glass);
  --dsw-alias-markdown-code-block:var(--rx-panel);
  --dsw-alias-markdown-inline-code:var(--rx-layer);
  --dsw-alias-scrollbar-bg-l1:var(--rx-line);
  --dsw-alias-state-error-primary:var(--rx-error);
  --dsw-alias-state-warn-primary:var(--rx-warn);
  --dsw-alias-state-success-primary:var(--rx-success);
  --dsw-alias-tooltip-bg:#2b2036;
  --dsw-alias-toast-bg:#2b2036;
  --dsw-specific-sidebar-fill:var(--rx-sidebar);
  --dsw-specific-sidebar-nav-item-active:var(--rx-layer);
  --dsw-specific-sidebar-nav-item-active-accent:var(--rx-brand);
  --dsw-specific-sidebar-nav-item-hover:var(--rx-hover);
  --dsw-specific-input-major:var(--rx-panel);
  --dsw-specific-login-input:var(--rx-panel);
  --dsw-specific-bubble:var(--rx-panel);
  --dsw-specific-bubble-highlight:var(--rx-layer);
  --dsw-specific-menu:var(--rx-panel);
  --dsw-specific-selector:var(--rx-panel);
  --dsw-specific-tip:var(--rx-panel);
  color:var(--rx-label);
  background:transparent;
}
body[data-dsh-sparxie="night"][data-sparxie-skin="on"][data-dsh-sparxie]{
  color-scheme:dark;
  --rx-label:#fff3fa;
  --rx-secondary:#ead8e6;
  --rx-muted:#c4afc7;
  --rx-brand:#f5b9d7;
  --rx-on-brand:#321623;
  --rx-brand-hover:#ffcee4;
  --rx-link:#aedbef;
  --rx-border:rgba(255,212,237,.20);
  --rx-hover:rgba(255,188,224,.12);
  --rx-sidebar:rgba(28,18,33,.74);
  --rx-glass:rgba(40,25,46,.82);
  --rx-panel:#302239;
  --rx-layer:#392842;
  --rx-control:#493450;
  --rx-line:rgba(242,175,213,.36);
  --rx-glow:rgba(132,96,170,.25);
  --rx-error:#ff9eb4;
  --rx-warn:#f5cd93;
  --rx-success:#9adcc7;
}
body[data-dsh-sparxie] :where(#root,#app,main,[data-ds-app],[data-ds-shell],[data-slot="conversation"],[data-slot="main"],[data-slot="workspace"],[data-conversation-scroll]){
  background-color:transparent;
}
body[data-dsh-sparxie] [data-slot="sidebar"]{
  background:var(--rx-sidebar);
  border-inline-end:1px solid var(--rx-border);
}
body[data-dsh-sparxie] [data-slot="sidebar"] button[class*="_newSession"]{
  color:var(--rx-label);
  background:var(--rx-glass);
  border-color:var(--rx-border);
}
body[data-dsh-sparxie] [data-slot="sidebar"] button[class*="_newSession"]:hover{
  background:var(--rx-layer);
}
body[data-dsh-sparxie] [class*="_previewBadge"]{
  background:var(--rx-layer);
  border-color:var(--rx-border);
  color:var(--rx-secondary);
}
body[data-dsh-sparxie] [data-composer-card]{
  background:var(--rx-panel);
  border-color:var(--rx-border);
  box-shadow:0 13px 36px -25px var(--rx-brand);
}
body[data-dsh-sparxie] [data-composer-card]:focus-within{
  outline:1px solid var(--rx-brand);
  outline-offset:3px;
}
body[data-dsh-sparxie][data-sparxie-skin="on"] .spk-bg{
  background:var(--rx-panel);
}
body[data-dsh-sparxie][data-sparxie-skin="on"] [data-slot="sidebar"]{
  background:color-mix(in srgb,var(--rx-sidebar) calc(100% * var(--spk-alpha-scale)),transparent);
  border-inline-end:1px solid var(--rx-border);
}
body[data-dsh-sparxie] .spk-preview{
  background:linear-gradient(145deg,#ffc6de,#fff9fc 47%,#b9dcf1);
}
body[data-dsh-sparxie="night"] .spk-preview{
  background:radial-gradient(ellipse at right,#7a3a52,#1b1424 65%,#283a52);
}
body[data-dsh-sparxie] .spk-preview-copy{
  background:var(--rx-panel);
  color:var(--rx-label);
}
body[data-dsh-sparxie] .spk-frame{color:var(--rx-brand)}
body[data-dsh-sparxie] [data-slot="sidebar"] [class*="_brandName"]{
  --dsw-alias-label-primary-inverted:var(--rx-panel);
}
/* Dual palettes. Preserve the host color semantics outside conversation surfaces. */
body[data-dsh-sparxie][data-sparxie-skin=on][data-dsh-sparxie]{
 --spk-hot:#fd2e6d;--spk-cool:#71ebf1;--spk-edge:#8f5df3;--spk-chalk:#f0d7fc;--spk-me:#ff96cf;--spk-space:19,13,48;
 --spk-surface-2:#2c194d;--spk-shape:7px 19px 8px 14px;
 --rx-brand:#9e2165;--rx-on-brand:#fff;--rx-control:#f1e9ff;--rx-panel:#fff9ff;--rx-label:#211738;--rx-secondary:#514567;--rx-sidebar:rgba(251,246,255,.93);
 --spk-accent:var(--rx-brand);
}
body[data-dsh-sparxie=night][data-sparxie-skin=on][data-dsh-sparxie]{
 --spk-hot:#d41a41;--spk-cool:#fdcf73;--spk-edge:#efb567;--spk-chalk:#fff1d5;--spk-me:#ff909e;--spk-space:32,13,24;
 --spk-surface-2:#411726;--spk-shape:18px 10px;
 --rx-brand:#ffc785;--rx-on-brand:#39131e;--rx-panel:#311d28;--rx-control:#54313f;--rx-layer:#462733;--rx-label:#fff4e3;--rx-secondary:#eed6ce;--rx-muted:#e3babc;--rx-sidebar:rgba(33,16,25,.94);--rx-glass:#301c27e8;--rx-border:#f6c1904a;--rx-line:#f6bf9066;--rx-hover:#ffb77621;
}
/* DSH routes plugin, market and task pages here, outside the conversation. */
body[data-dsh-sparxie] [data-global-panel=true]{
 --dsw-alias-bg-base:var(--rx-panel);
 --dsw-alias-label-tertiary:var(--rx-secondary);
 --dsw-alias-label-quaternary:var(--rx-muted);
 background:var(--rx-panel);color:var(--rx-label);
}
/* Windows 的 AppFrame 默认把侧栏底色铺满窗口。保留标题栏伪元素与侧栏自身的填色。 */
html[data-windows-titlebar] body[data-dsh-sparxie][data-spk-bg=on] [data-slot="root"][data-plugin="@deepseek-ai/dsh-client-ui-layout"] > :has(> [data-shell-overlay]){
 background-color:transparent;
}
body[data-dsh-sparxie] [data-slot="sidebar"]{isolation:isolate}
body[data-dsh-sparxie] header[data-window-drag]:has([data-conversation-header-leading]):not([class*="_headerBlank"]){background:linear-gradient(180deg,var(--rx-panel),color-mix(in srgb,var(--rx-panel) 78%,transparent));backdrop-filter:blur(9px)}
body[data-dsh-sparxie] .spk-fox{display:inline-flex;align-items:center;justify-content:center;flex:none;filter:drop-shadow(0 2px 2px #300d2b44);width:26px;height:26px}
.spk-fox svg,.spk-avatar svg{display:block;width:100%;height:100%}
body[data-dsh-sparxie] .spk-fox--hero{width:46px;height:46px;transform:rotate(-11deg)}
body[data-dsh-sparxie] .spk-fox--brand{transform:rotate(10deg)}
body[data-dsh-sparxie] .spk-fox--seal{width:22px;height:22px;transform:rotate(-22deg)}
/* Keep the signature out of the scrollable workspace list as well as the footer. */
@media (min-width:901px) and (min-height:540px){
 body[data-dsh-sparxie][data-spk-seal=on][data-spk-side=wide] [data-slot="sidebar"] :has(> [data-sidebar-scrollport]){
  margin-bottom:112px;
 }
}
@media (max-height:539px){
 body[data-dsh-sparxie] .spk-seal{display:none}
}
body[data-dsh-sparxie] .rx-calligraphy{gap:3px;bottom:calc(var(--spk-foot-inset,96px) + 13px);left:20px;opacity:1;transform:rotate(-6deg);filter:drop-shadow(1px 2px 2px #140c25a8)}
.rx-calligraphy-zh{font:1000 34px/1.17 'Microsoft YaHei',sans-serif;letter-spacing:.04em;color:white;-webkit-text-stroke:1.4px #321653;text-shadow:2px 2px #ff468b,4px 4px #6ae8ed;transform:skew(-10deg)}
body[data-dsh-sparxie=night] .rx-calligraphy-zh{font-family:KaiTi,STKaiti,serif;font-size:40px;background:linear-gradient(150deg,#fff4bf 20%,#ffc470 56%,#f13451 82%);background-clip:text;color:transparent;-webkit-text-stroke:.4px #ffd3a4;text-shadow:none}
.rx-calligraphy-en{font:italic 900 10px/1.6 Georgia,serif;letter-spacing:2px;color:var(--spk-cool);padding:0 6px;background:#241331ec;clip-path:polygon(8% 0,100% 0,92% 100%,0 100%)}
body[data-dsh-sparxie][data-spk-side=narrow] .spk-seal{display:none}
body[data-dsh-sparxie]:not([data-spk-custom]) .spk-side-figure{
 height:min(36vh,calc(var(--spk-side-w)*1.14));background-position:50% 49%;background-size:122% auto;
 mask-image:radial-gradient(ellipse 58% 54% at 50% 50%,#000 29%,#000a 66%,transparent 94%);
}
body[data-dsh-sparxie=night]:not([data-spk-custom]) .spk-side-figure{background-position:50% 22%;background-size:136% auto}
body[data-dsh-sparxie] .spk-side-shade{display:none}
body[data-dsh-sparxie] .spk-bg-read{background:linear-gradient(0deg,rgba(var(--spk-space),.94),rgba(var(--spk-space),.54) 22%,transparent 50%),radial-gradient(ellipse 65% 70% at 22% 85%,rgba(var(--spk-space),.73),transparent 90%)}
body[data-dsh-sparxie][data-spk-screen=chat] .spk-bg-read{background:radial-gradient(ellipse 75% 90% at 18% 86%,rgba(var(--spk-space),.99) 15%,rgba(var(--spk-space),.85) 47%,transparent 88%),linear-gradient(0deg,rgba(var(--spk-space),.96),transparent 44%)}
body[data-dsh-sparxie] [data-spk-mode]{position:relative}
body[data-dsh-sparxie] [data-spk-mode]:has(>.spk-channel)[data-content-phase=active]{padding-top:76px}
.spk-channel{position:absolute;left:30px;top:13px;display:flex;align-items:center;gap:10px;color:#251333;z-index:2;isolation:isolate;transform:rotate(-1.3deg);pointer-events:none;user-select:none;font-family:'Microsoft YaHei',sans-serif}
.spk-channel:before,.spk-audience:before{content:"";position:absolute;inset:2px -17px 2px 24px;z-index:-1;background:linear-gradient(115deg,#fff 50%,var(--spk-chalk));border:2px solid #fff;border-radius:6px 16px 4px 6px;box-shadow:2px 2px var(--spk-cool),-2px -2px var(--spk-hot),0 4px 12px #19032333}
.spk-audience{
 position:absolute;right:30px;top:19px;z-index:2;isolation:isolate;pointer-events:none;user-select:none;
 display:flex;align-items:center;gap:5px;padding:0 14px;height:42px;transform:rotate(1.3deg);
 color:#251333;font:800 13px/1 'Microsoft YaHei',sans-serif;white-space:nowrap;
}
.spk-audience:before{inset:0;border-radius:15px 6px 6px 4px;background:linear-gradient(115deg,var(--spk-chalk),#fff 70%)}
.spk-audience svg{color:#b71755}
body[data-dsh-sparxie=night] .spk-audience svg{color:#a22036}
.spk-audience b{font:900 20px/1 Arial,sans-serif;letter-spacing:-.5px}
@media(max-width:850px){.spk-audience{right:16px;transform:scale(.85) rotate(1.3deg);transform-origin:right top}}
.spk-channel b{font-size:15px;line-height:21px;letter-spacing:1px;font-weight:900}
.spk-channel b:after{content:' ✦';color:var(--spk-hot)}
.spk-channel small{display:flex;align-items:center;gap:6px;font:800 9px/15px Arial;letter-spacing:.8px}
.spk-channel strong{background:#c51752;color:white;padding:0 4px;border-radius:2px}
.spk-channel em{font-style:normal}
.spk-avatar{background:radial-gradient(circle at 38% 18%,var(--spk-hot),#1a0b29 105%);border:2px solid white;box-shadow:0 0 0 2px var(--spk-edge),2px 2px 0 2px var(--spk-cool);width:57px;height:57px;border-radius:50%;padding:5px;box-sizing:border-box;transform:rotate(-9deg);pointer-events:auto;cursor:pointer}
.spk-avatar:before{content:"";position:absolute;left:0;top:-9px;width:20px;height:16px;background:var(--spk-hot);clip-path:polygon(0 17%,32% 44%,52% 0,71% 45%,100% 19%,80% 99%,18% 99%);transform:rotate(-22deg)}
body[data-spk-air=on] .spk-channel strong{background:#aa0938;animation:spk-pulse 1.15s infinite alternate}
body[data-spk-air=on] .spk-eyes{fill:var(--spk-cool);filter:drop-shadow(0 0 3px var(--spk-cool))}
@keyframes spk-pulse{to{box-shadow:0 0 8px var(--spk-hot)}}
body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-seat]{--dsh-composer-card-max-width:100%;--dsw-alias-label-primary:white;--dsw-alias-label-secondary:#ece1fd;--dsw-alias-label-tertiary:#dbc6ee;--dsw-alias-label-quaternary:#d6c2ef;color:white}
/* 输入条始终是深色，浮层按昼夜面板取色，不能继承输入条的白字。 */
body[data-dsh-sparxie] :is([data-composer-overlay],[data-trigger-menu]){
 --dsw-alias-label-primary:var(--rx-label);
 --dsw-alias-label-secondary:var(--rx-secondary);
 --dsw-alias-label-tertiary:var(--rx-secondary);
 --dsw-alias-label-quaternary:var(--rx-secondary);
 color:var(--rx-label);
}
body[data-dsh-sparxie] [data-trigger-menu]{
 background-color:var(--rx-panel);
 /* 宿主深浅色与主题可相反，MenuSurface 的子层也要使用同一底色。 */
 --dsw-menu-surface-fill:var(--rx-panel);
 --dsw-menu-backdrop-filter:none;
 --dsw-specific-menu:var(--rx-panel);
 --dsw-alias-menu-icon:var(--rx-label);
 --dsw-alias-interactive-bg-hover:var(--rx-control);
}
body[data-dsh-sparxie] [data-trigger-menu] [role=option][aria-selected=true]{
 box-shadow:inset 3px 0 var(--rx-brand);
}
body[data-dsh-sparxie] [data-spk-mode=live][data-content-phase=hero] [data-composer-seat]{margin-top:auto;margin-bottom:1.5vh}
body[data-dsh-sparxie] [data-spk-mode=live] [class*="_heroWorkspaceRow"]{margin:0 20px 5px;align-self:flex-start;background:rgba(var(--spk-space),.78);border-radius:9px;padding:2px 10px;color:white}
body[data-dsh-sparxie] [data-spk-mode=live] [class*="_headline"]:has([class*="titleGroup"]){justify-content:flex-start;margin:0 20px 8px;align-self:flex-start}
body[data-dsh-sparxie] [data-spk-mode=live] [class*="titleGroup"]{background:rgba(var(--spk-space),.81);border-left:3px solid var(--spk-cool);border-radius:2px 16px 16px 2px;padding:6px 14px}
body[data-dsh-sparxie][data-spk-headline=on] [data-spk-mode=live] [class*="titleGroup"]>span:first-child:after{font:800 clamp(17px,1.45vw,26px)/1.55 'Microsoft YaHei',sans-serif;color:#fff;text-shadow:1px 2px rgb(var(--spk-space))}
body[data-dsh-sparxie=night][data-spk-headline=on] [data-spk-mode=live] [class*="titleGroup"]>span:first-child:after{font-family:KaiTi,serif;color:#ffeaca}
body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-card]{position:relative;gap:4px;background:linear-gradient(110deg,rgba(var(--spk-space),.98),var(--spk-surface-2));border:1.5px solid var(--spk-chalk);border-radius:var(--spk-shape);box-shadow:-2px -2px var(--spk-hot),2px 2px var(--spk-cool),0 8px 20px #0c011841;max-width:100%;color:white}
body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-card]:focus-within{outline:none;animation:spk-glow 1.5s ease-in-out alternate infinite}
@keyframes spk-glow{to{box-shadow:-2px -2px var(--spk-cool),2px 2px var(--spk-hot),0 0 16px var(--spk-edge)}}
body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-card][data-spk-flat]{display:grid;grid-template-columns:minmax(0,1fr) 516px;align-items:center;padding:7px 8px;min-height:66px}
[data-spk-flat]>[data-spk-input]{grid-column:1;grid-row:1;min-width:0;background:#10092070;border-radius:6px;box-shadow:inset 0 0 0 1px #ffdefa33}
[data-spk-flat]>[data-spk-row]{grid-column:2;grid-row:1;min-width:0;padding:2px 4px;gap:6px}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] button{color:var(--spk-chalk)}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] button:is([class*="_trigger"],[class*="_add"]){background:#ffffff0d;border:1px solid #f3d3ff88;box-shadow:1px 1px var(--spk-edge);border-radius:6px 10px}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] button:hover{background:#ffffff29}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] button[class*="_primary"]{background:var(--spk-hot);color:#fff;border-radius:9px;border:1px solid var(--spk-chalk);box-shadow:1px 1px var(--spk-cool)}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] button[class*="_primary"]:active{transform:scale(.94)}
[data-spk-flat] [class*="_trailing"]:before{content:'♥';color:#fa3e82;text-shadow:1px 1px var(--spk-cool);font-size:22px}
[data-dsh-sparxie=night] [data-spk-flat] [class*="_trailing"]:before{content:'✿';color:#ffd578}
body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-placeholder]{color:#dfd2f2}
body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-input]{color:white;caret-color:var(--spk-cool)}
body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-dock]{background:rgba(var(--spk-space),.86);border-radius:8px;padding-inline:12px}
/* Keep the transcript's actual scrollport and turn anchors. */
body[data-dsh-sparxie] [data-spk-mode=live] [class*="_frame"]:has([data-spk-flow=live]){margin-top:auto}
body[data-dsh-sparxie] [data-spk-flow=live]{margin-inline:0 auto;max-width:min(760px,100%);color:#fff}
body[data-dsh-sparxie] [data-spk-flow=live] :is([data-chat-flow-kind=user],[data-chat-flow-kind=assistant-step]):not([data-chat-group-part=reasoning]){position:relative;box-sizing:border-box;padding-left:4.3em;max-width:100%;background:linear-gradient(95deg,rgba(var(--spk-space),.89),rgba(var(--spk-space),.72));border-radius:7px 15px;padding-block:6px;padding-right:14px;align-self:flex-start;width:fit-content;min-width:200px;--dsw-alias-label-primary:#fff;--dsw-alias-label-secondary:#f1e2fc;--dsw-alias-label-tertiary:#ddc7f1;color:white}
body[data-dsh-sparxie] [data-spk-flow=live] [class*="_userRow"]{justify-content:flex-start;align-items:flex-start}
body[data-dsh-sparxie] [data-spk-flow=live] [data-message-bubble]{background:none;color:white;box-shadow:none;padding:2px 0}
body[data-dsh-sparxie] [data-spk-flow=live] [data-chat-flow-kind=user]:before,body[data-dsh-sparxie] [data-spk-flow=live] [data-chat-flow-kind=assistant-step]:not([data-chat-group-part=reasoning]):before{
 content:"我  :";position:absolute;left:12px;top:7px;color:var(--spk-me);font-weight:900;font-size:15px;line-height:24px;pointer-events:none}
body[data-dsh-sparxie] [data-spk-flow=live] [data-chat-flow-kind=assistant-step]:not([data-chat-group-part=reasoning]):before{content:"火花 :";color:var(--spk-cool)}
body[data-dsh-sparxie=night] [data-spk-flow=live] [data-chat-flow-kind=assistant-step]:not([data-chat-group-part=reasoning]):before{content:"花火 :"}
/* Let the host hide the toolbar and its fill together. Never paint the empty turn wrapper. */
body[data-dsh-sparxie] [data-spk-flow=live] :is([data-clock=end],[data-turn-process],[data-step-process],[data-chat-running]){
 --dsw-alias-label-primary:#fff;
 --dsw-alias-label-secondary:#fff;
 --dsw-alias-label-tertiary:var(--spk-chalk);
 --dsw-alias-label-quaternary:var(--spk-chalk);
 --dsw-alias-interactive-bg-hover:#ffffff20;
 --dsw-alias-link:var(--spk-cool);
 --dsw-alias-border-l2:#ffffff38;
 color:var(--spk-chalk);
}
body[data-dsh-sparxie] [data-spk-flow=live] :is([data-clock=end],[data-turn-process],[data-chat-running]:not([data-holding])){
 box-sizing:border-box;width:fit-content;max-width:100%;padding:0 9px;
 background:rgba(var(--spk-space),.88);border:0;border-radius:7px 12px;
}
body[data-dsh-sparxie] [data-spk-flow=live] [data-clock=end]{margin-left:0;min-height:32px}
body[data-dsh-sparxie] [data-spk-flow=live] [data-turn-process]:is(:hover,:focus-visible):enabled{color:var(--spk-cool);background:var(--spk-surface-2)}
body[data-dsh-sparxie] [data-spk-flow=live] [data-step-process]:not([hidden]){
 box-sizing:border-box;max-width:100%;padding:7px 12px;background:rgba(var(--spk-space),.93);
 border-radius:7px 13px;box-shadow:inset 2px 0 var(--spk-edge);
}
body[data-dsh-sparxie] [data-spk-flow=live] [data-process-activity]{color:var(--spk-cool)}
body[data-dsh-sparxie][data-spk-bg=on] [data-chat-flow] [data-chat-flow-kind] :is(p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th){text-shadow:none}
body[data-dsh-sparxie][data-spk-screen] [data-chat-flow] [data-chat-flow-kind=assistant-step][data-spk-long]:not([data-chat-group-part=reasoning]){
 background:rgba(var(--spk-space),.96);box-shadow:0 6px 26px #0d05153d;border:1px solid #ffffff42;border-left:3px solid var(--spk-cool);padding:16px 20px;border-radius:var(--spk-shape);
 max-width:100%;width:100%;box-sizing:border-box;color:white;overflow-wrap:anywhere;
 --dsw-alias-label-primary:white;--dsw-alias-label-secondary:#f3e6fc;--dsw-alias-label-tertiary:#ddcbe7;--dsw-alias-markdown-code-block:#110b21;--dsw-alias-markdown-inline-code:#432947}
body[data-dsh-sparxie][data-spk-screen] [data-spk-flow=live] [data-chat-flow-kind=assistant-step][data-spk-long]:not([data-chat-group-part=reasoning]):before{position:static;display:block;content:'◆   DeepSeek';font:700 12px/24px Consolas,monospace;letter-spacing:1px;margin-bottom:5px}
body[data-dsh-sparxie] [data-spk-long] :is(pre,code){color:var(--spk-cool)}
body[data-dsh-sparxie] [data-spk-long] :is(strong,a){color:var(--spk-me)}
body[data-dsh-sparxie] [data-spk-flow=base]{background:var(--rx-panel);border-radius:12px;padding:10px}
body[data-dsh-sparxie] [data-spk-mode=live][data-content-phase=active] [data-composer-seat]{background:linear-gradient(110deg,rgba(var(--spk-space),.9),var(--spk-surface-2));border-top:2px solid var(--spk-edge);padding-block:10px 4px}
.spk-effects{position:fixed;pointer-events:none;inset:0;overflow:hidden;z-index:2000}
.spk-glitch{position:absolute;inset:0 -25%;background:repeating-linear-gradient(0deg,transparent 0 28px,#8f5df39c 29px 31px,transparent 32px 58px,#71ebf199 58px 64px)}
.spk-sweep{position:absolute;top:35%;width:min(22vw,270px);filter:drop-shadow(0 0 22px #ffb365)}
.spk-bit{position:absolute;font:900 19px/1 Arial;filter:drop-shadow(0 0 4px currentColor)}
body[data-dsh-sparxie] .spk-petal.rx-star{mask:none;clip-path:polygon(50% 5%,62% 35%,94% 50%,61% 61%,50% 94%,38% 62%,7% 50%,38% 37%);background:var(--spk-cool);scale:.68}
body[data-dsh-sparxie=day] .spk-petal.rx-star:nth-child(even){background:var(--spk-hot);clip-path:polygon(0% 20%,15% 20%,15% 5%,40% 5%,40% 20%,60% 20%,60% 5%,85% 5%,85% 20%,100% 20%,100% 55%,50% 100%,0% 55%)}
body[data-dsh-sparxie=night] .spk-petal.rx-star:nth-child(even){clip-path:none;mask:radial-gradient(circle at 50% 25%,black 0 21%,transparent 22%),radial-gradient(circle at 25% 45%,black 0 21%,transparent 22%),radial-gradient(circle at 75% 45%,black 0 21%,transparent 22%),radial-gradient(circle at 35% 75%,black 0 21%,transparent 22%),radial-gradient(circle at 65% 75%,black 0 21%,transparent 22%);background:linear-gradient(120deg,#fff1ad,#fa425d)}
body[data-dsh-sparxie=night] .spk-petal.rx-star:nth-child(3n){mask:none;clip-path:polygon(1% 55%,25% 32%,44% 22%,67% 43%,100% 19%,88% 51%,99% 81%,65% 58%,42% 77%,24% 73%);background:linear-gradient(145deg,#fff1b1,#ff4a32)}
body[data-spk-motion=no] :is(.spk-petal,.spk-frame,.spk-channel strong,[data-composer-card],.spk-bg-img){transition:none!important;animation:none!important}
body[data-spk-motion=no] .spk-petal{display:none}
body[data-spk-economy=yes]{--spk-glass-blur:0px!important}
body[data-spk-paused] :is(.spk-petal,.spk-frame,.spk-channel strong,[data-composer-card]){animation-play-state:paused!important}
@media(max-width:850px){.spk-channel{left:16px;transform:scale(.85);transform-origin:left top}body[data-dsh-sparxie] [data-spk-mode=live] [class*="_headline"]:has([class*="titleGroup"]){margin-left:6px}}


body[data-dsh-sparxie] [data-spk-flow=live] [class*="_userStack"]{max-width:100%;align-items:flex-start}
body[data-dsh-sparxie] [data-spk-flow=live] [data-chat-flow-kind=user] [class*="_userRow"]{gap:0}

body[data-dsh-sparxie] [class*="previewBadge"]:after{content:"✦";color:var(--spk-hot);mask:none;background:none;font:900 14px/16px Arial;width:15px;text-align:center}
body[data-dsh-sparxie] [data-spk-mode=live][data-content-phase=active] [data-composer-seat]{background-image:radial-gradient(#ef4a982d 1px,transparent 1.5px),linear-gradient(110deg,rgba(var(--spk-space),.95),var(--spk-surface-2));background-size:7px 7px,cover}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] [class*="_primary"]:disabled{opacity:.67}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] [class*="_primary"]:not(:disabled){box-shadow:1px 1px var(--spk-cool),0 0 10px #fd2e6d66}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] [class*="_primary"]:not(:disabled):hover{background:var(--spk-hot);filter:brightness(1.18)}
body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-card]:has([data-spk-input]) [data-slot="conversation.input.attachments"]{color:var(--spk-text-primary)}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] [class*="_trigger"] span{color:inherit}
body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-chip]{color:var(--spk-text-primary);background:var(--spk-surface)}
body[data-dsh-sparxie] [data-spk-flow=live] [data-chat-flow-kind=user] [data-message-bubble] {color:#fff}
body[data-dsh-sparxie] [data-spk-flow=live] [data-chat-flow-kind=assistant-step]:not([data-spk-long]):not([data-chat-group-part=reasoning]),body[data-dsh-sparxie] [data-spk-flow=live] [data-chat-flow-kind=user]{background:linear-gradient(90deg,rgba(var(--spk-space),.9),rgba(var(--spk-space),.8));border-left:2px solid var(--spk-cool)}
body[data-dsh-sparxie] [data-spk-flow=live] [data-chat-flow-kind=user]{border-left-color:var(--spk-me)}

body[data-dsh-sparxie] [data-spk-mode=live] [data-composer-card]{background-color:rgb(var(--spk-space))}
body[data-dsh-sparxie] [data-spk-mode=live] [data-spk-row] [class*="_trigger"]{min-height:30px}

body[data-dsh-sparxie] .spk-bg-read{opacity:clamp(0,calc(var(--spk-read-strength, .25)*3.45),1)}
body[data-dsh-sparxie][data-spk-screen] [data-chat-flow] [data-chat-flow-kind=assistant-step][data-spk-long]:not([data-chat-group-part=reasoning]){background:rgba(var(--spk-space),calc(.88 + .12 * var(--spk-read-strength,.25)))}
body[data-dsh-sparxie=day] [data-spk-flat] [data-spk-row] [class*="_trailing"]:before{content:"";width:20px;height:18px;flex:none;display:block;background:linear-gradient(#ff88bb,#f01461);clip-path:polygon(0% 20%,15% 20%,15% 5%,40% 5%,40% 20%,60% 20%,60% 5%,85% 5%,85% 20%,100% 20%,100% 55%,50% 100%,0% 55%)}
body[data-dsh-sparxie] [data-conversation-tabs] [aria-selected=true]{color:var(--rx-brand)}

/* 思维链：原来没有卡片衬底，文字直接压在背景图上所以看不清 —— 补一层可读衬底与文字色 */
body[data-dsh-sparxie] [data-chat-flow] [data-chat-group-part=reasoning]{
  background:var(--spk-surface);
  color:var(--spk-text-secondary);
  border-left:2px solid var(--spk-cool);
  border-radius:10px;
  padding:8px 12px;
  margin-block:2px;
}
body[data-dsh-sparxie] [data-chat-group-part=reasoning] :is(p,li,span,div,strong,em,td,th){color:inherit}
/* 思维链里的代码不要跟主题强调色：白天强调色是浅青，压在浅底上看不见 */
body[data-dsh-sparxie] [data-chat-group-part=reasoning] :is(pre,code){
  color:var(--spk-text-primary);
  background:var(--dsw-alias-markdown-code-block,rgba(245,240,234,.88));
}
/* 徽记：白天用玩偶图，黑夜保留狐狸；飞行物统一用玩偶图 */
.spk-fox-svg,.spk-fox-plush{width:100%;height:100%;display:block;object-fit:contain}
.spk-fox-plush{display:none}
body[data-dsh-sparxie=day] .spk-fox-svg{display:none}
body[data-dsh-sparxie=day] .spk-fox-plush{display:block}
.spk-avatar-plush{display:none;width:100%;height:100%;object-fit:contain}
body[data-dsh-sparxie=day] .spk-avatar svg{display:none}
body[data-dsh-sparxie=day] .spk-avatar .spk-avatar-plush{display:block}
.spk-sweep-img{display:block;width:100%;height:auto;filter:drop-shadow(0 6px 18px rgba(48,13,43,.35))}
/* 消息里提到的文件 / 引用芯片：白天浅底深字、夜间深底浅字 */
body[data-dsh-sparxie] :is([class*="fileMention"],[class*="reference-chip"],[class*="referenceChip"],[class*="referenceSummary"]){
  background:var(--spk-surface);color:var(--spk-text-primary);
  border:1px solid rgba(43,30,36,.14);border-radius:8px;padding-inline:6px;
}
body[data-dsh-sparxie=night] :is([class*="fileMention"],[class*="reference-chip"],[class*="referenceChip"],[class*="referenceSummary"]){
  background:rgba(var(--spk-space),.88);color:var(--spk-text-primary);
  border-color:rgba(255,255,255,.22);
}
body[data-dsh-sparxie] [data-slot="conversation.input.attachments"] :is([class*="attachment"],[class*="chip"]){
  background:var(--spk-surface);color:var(--spk-text-primary);border-radius:10px;
}
body[data-dsh-sparxie=night] [data-slot="conversation.input.attachments"] :is([class*="attachment"],[class*="chip"]){
  background:rgba(var(--spk-space),.88);color:var(--spk-text-primary);
}

/* ===== 宿主浅色容器的对比度兜底（v1.0.5） ===== */
/* 工具 / 过程面板：宿主用浅色代码底，夜间白字压上去几乎看不见 */
body[data-dsh-sparxie] :is([data-step-process-body],[data-step-process-content],[data-turn-process-tool-calls],[data-turn-process-messages],[data-inspect]){
  background:var(--spk-surface)!important;
  color:var(--spk-text-primary)!important;
  border-radius:var(--spk-shape,10px);
  padding:10px 12px;
}
body[data-dsh-sparxie] :is([data-step-process-body],[data-step-process-content],[data-turn-process-tool-calls],[data-turn-process-messages],[data-inspect]) *{color:inherit}
body[data-dsh-sparxie] :is([data-step-process-body],[data-turn-process-tool-calls]) :is(pre,code){
  background:rgba(var(--spk-space),.9);
  color:var(--spk-text-primary);
  border-radius:8px;
}
/* 消息里的文件引用 / 会话引用胶囊：统一成主题胶囊，内层文字继承外层颜色 */
body[data-dsh-sparxie] :is([class*="fileMention"],[class*="reference-chip"],[class*="referenceChip"],[class*="referenceSummary"]){
  background:var(--spk-surface)!important;
  color:var(--spk-text-primary)!important;
  border:1px solid rgba(43,30,36,.14);
  border-radius:999px;
  padding-inline:7px;
}
body[data-dsh-sparxie=night] :is([class*="fileMention"],[class*="reference-chip"],[class*="referenceChip"],[class*="referenceSummary"]){
  border-color:rgba(255,255,255,.22);
}
body[data-dsh-sparxie] :is([class*="fileMention"],[class*="reference-chip"],[class*="referenceChip"],[class*="referenceSummary"]) *{color:inherit}
/* 输入区附件芯片：圆角 + 主题底色，不再留宿主的白色直角块 */
body[data-dsh-sparxie] [data-slot="conversation.input.attachments"] :is([class*="attachment"],[class*="chip"]){
  background:var(--spk-surface)!important;
  color:var(--spk-text-primary)!important;
  border-radius:var(--spk-shape,10px)!important;
}
body[data-dsh-sparxie=night] [data-slot="conversation.input.attachments"] :is([class*="attachment"],[class*="chip"]){
  background:rgba(var(--spk-space),.88)!important;
}
body[data-dsh-sparxie] [data-slot="conversation.input.attachments"] :is([class*="attachment"],[class*="chip"]) *{color:inherit}

/* ===== v1.0.6：状态行闪光分隔条 + 白天模式的行内代码/文件路径对比度 ===== */
/* CommandStatusRow 的 separator（data-shimmer-decoration）在主题里被继承成亮色，
   会变成一整条灰白粗条；收成 1px 的淡线 */
body[data-dsh-sparxie] [data-shimmer-decoration]{
  background:none!important;
  height:1px!important;min-height:0!important;align-self:center;
  opacity:.28;border-radius:0!important;flex:1 1 auto!important;
}
/* 行内代码（文件路径、DOM 属性这类）：改成图三那种深底 + 主题青字，昼夜一致 */
body[data-dsh-sparxie] [data-chat-flow] code:not(pre code),
body[data-dsh-sparxie] [data-chat-flow] :is([class*="fileMention"],[class*="reference-chip"],[class*="referenceChip"],[class*="referenceSummary"]){
  background:rgba(var(--spk-space),.9)!important;
  color:var(--spk-cool)!important;
  border:1px solid rgba(255,255,255,.14)!important;
  border-radius:6px!important;
  padding-inline:6px;
}
body[data-dsh-sparxie] [data-chat-flow] :is([class*="fileMention"],[class*="reference-chip"],[class*="referenceChip"],[class*="referenceSummary"]) *{color:inherit!important}

/* ===== v1.0.7：命令行空输出块（_3ip3HW_body）+ 补两个缺失的宿主 token ===== */
body[data-dsh-sparxie]{
  --dsw-alias-label-shimmer:var(--spk-cool);
  --dsw-alias-label-caption:var(--spk-text-tertiary);
}
/* 命令输出区：跟随主题表面色，别用宿主的代码块浅灰底 */
body[data-dsh-sparxie] [class*="_3ip3HW_body"]{
  background:var(--spk-surface)!important;
  color:var(--spk-text-primary)!important;
  border-color:rgba(255,255,255,.18)!important;
  border-radius:var(--spk-shape,10px)!important;
  padding:8px 12px!important;
  margin:4px 0 4px 4px!important;
}
body[data-dsh-sparxie=day] [class*="_3ip3HW_body"]{
  border-color:rgba(43,30,36,.16)!important;
}
/* 空内容（纯空白）的输出块直接不显示，避免出现一条空白灰条 */
body[data-dsh-sparxie] [class*="_3ip3HW_body"]:empty{
  display:none!important;
}
/* 状态行的摘要文字用主题次要色 */
body[data-dsh-sparxie] [class*="_3ip3HW_summary"]{color:var(--spk-text-secondary)!important}
body[data-dsh-sparxie] [class*="_3ip3HW_summary"] *{color:inherit!important}

/* ===== v1.0.8：撤回对过程面板容器本身的着色（空容器会被 padding 撑成一条灰条） ===== */
body[data-dsh-sparxie] :is([data-step-process-body],[data-step-process-content],[data-turn-process-tool-calls],[data-turn-process-messages],[data-inspect]){
  background:transparent!important;
  padding:0!important;
  border-radius:0!important;
}
body[data-dsh-sparxie] :is([data-step-process-body],[data-step-process-content],[data-turn-process-tool-calls],[data-turn-process-messages],[data-inspect]):empty{
  display:none!important;
}

/* ===== v1.0.9：消息操作按钮常显（宿主默认 opacity:0，悬停才出现） ===== */
body[data-dsh-sparxie] [data-chat-flow] :is([data-actions-reveal],[data-turn-tail],[data-turn-trigger]) [class*="_actions"],
body[data-dsh-sparxie] [data-chat-flow] [data-actions-reveal='hover'] [class*="_actions"],
body[data-dsh-sparxie] :is([data-chat-flow-kind='user'],[data-chat-flow-kind='steering']) [class*="_actions"]{
  opacity:1!important;
  transition:none!important;
}

/* ===== 思考正文：底色做实、文字提到主色，避免叠图后发灰 ===== */
body[data-dsh-sparxie] [data-chat-flow] [data-chat-group-part=reasoning]{
  background:rgba(255,253,251,.95)!important;
  color:var(--spk-text-primary)!important;
  border-left:2px solid var(--spk-cool);
  border-radius:10px;
  padding:8px 12px;
}
body[data-dsh-sparxie=night] [data-chat-flow] [data-chat-group-part=reasoning]{
  background:rgba(27,24,34,.95)!important;
  color:var(--spk-text-primary)!important;
}
body[data-dsh-sparxie] [data-chat-group-part=reasoning] *{
  color:inherit!important;
  opacity:1!important;
}
/* 思考行折叠时的摘要也提亮一档 */
body[data-dsh-sparxie] [data-chat-group-part=reasoning] [class*="_summary"]{
  color:var(--spk-text-secondary)!important;
}

/* ===== v1.0.10：飞行物按方向区分（黑夜=面具，白天=玩偶），并保证 svg 尺寸 ===== */
.spk-sweep svg{display:block;width:100%;height:auto}

/* ===== v1.0.16：过程行只白标题；终端/展示卡按真实节点兜底 ===== */
/* 思考块：不加任何方框 */
body[data-dsh-sparxie] [data-chat-flow] [data-chat-group-part=reasoning]{
  background:transparent!important;border:0!important;padding:0!important;box-shadow:none!important;
}
/* 行级文字（标题/摘要/图标）白色——不碰正文 */
body[data-dsh-sparxie] :is([data-turn-process],[data-step-process],[data-clock=end],[data-chat-group-part=reasoning]){color:#fff!important}
body[data-dsh-sparxie] :is([data-turn-process],[data-step-process],[data-clock=end],[data-chat-group-part=reasoning])
  :is([data-disclosure-header],[data-step-process-icon],[data-step-process-chevron],[class*="_title"],[class*="_summary"],[class*="_leading"]){
  color:#fff!important;
}
/* 终端 / 命令输出面板：深底白字（真实节点 data-inspect-scope / data-terminal） */
body[data-dsh-sparxie] :is([data-inspect-scope],[data-terminal],[data-terminal-banner]){
  background:rgba(var(--spk-space),.93)!important;
  color:#fff!important;
  border-radius:10px!important;
}
body[data-dsh-sparxie] :is([data-inspect-scope],[data-terminal]) *{color:#fff!important}
body[data-dsh-sparxie] [data-command-text]{color:#fff!important}
/* 展示出来的文件卡：不被行级白色牵连，跟随主题正文字色 */
body[data-dsh-sparxie] :is([data-presented-file],[data-presented-files-row]){color:var(--spk-text-primary)!important}
body[data-dsh-sparxie] :is([data-presented-file],[data-presented-files-row]) *{color:var(--spk-text-primary)!important}

/* ===== v1.0.17：思考正文白字+柔光；代码块白天浅底 ===== */
/* 思考正文：白色 + 轻描边，不加任何底色方框 */
body[data-dsh-sparxie] [data-slot="conversation.chat.reasoning.body"],
body[data-dsh-sparxie] [data-variant=think],
body[data-dsh-sparxie] [data-variant=think] *{
  color:#fff!important;
  text-shadow:0 1px 3px rgba(0,0,0,.62);
}
/* 行内代码在思考正文里保持可读（浅底不能配青字） */
body[data-dsh-sparxie] [data-variant=think] :is(pre,code){
  text-shadow:none;
  background:rgba(0,0,0,.28)!important;
  color:#fff!important;
}
/* 代码块：白天用浅底，shiki 的深色 token 才看得见 */
body[data-dsh-sparxie=day] [data-spk-long]{
  --dsw-alias-markdown-code-block:#f8f3ed;
  --dsw-alias-markdown-inline-code:#efe7dd;
}
body[data-dsh-sparxie=day] :is([data-code-block-content],[data-markdown-fence]){
  background:#f8f3ed!important;
  color:#1f2328!important;
}
body[data-dsh-sparxie=day] :is([data-code-block-content],[data-markdown-fence]) :is(div,span,code,pre){
  text-shadow:none;
}

/* ===== v1.0.18：复制按钮（终端面板 / 代码块）配色 ===== */
/* 终端/命令面板：深底上给半透明胶囊 + 白色图标 */
body[data-dsh-sparxie] :is([data-terminal-banner],[data-terminal],[data-inspect-scope]) button[class*="_copyButton"]{
  background:rgba(255,255,255,.10)!important;
  color:#fff!important;
  border:1px solid rgba(255,255,255,.22)!important;
  border-radius:8px!important;
  box-shadow:none!important;
}
body[data-dsh-sparxie] :is([data-terminal-banner],[data-terminal],[data-inspect-scope]) button[class*="_copyButton"] *,
body[data-dsh-sparxie] :is([data-terminal-banner],[data-terminal],[data-inspect-scope]) button[class*="_copyButton"] svg{
  color:#fff!important;
  fill:currentColor!important;
}
/* 白天浅色代码块里的复制键：深色图标 */
body[data-dsh-sparxie=day] :is([data-markdown-fence],[data-code-block-content]) button[class*="_copyButton"]{
  background:rgba(0,0,0,.06)!important;
  color:#1f2328!important;
  border:1px solid rgba(0,0,0,.15)!important;
}
body[data-dsh-sparxie=day] :is([data-markdown-fence],[data-code-block-content]) button[class*="_copyButton"] *{
  color:#1f2328!important;
}

/* ===== v1.0.19：写文件/diff 面板恢复可读；发送占位气泡跟随主题 ===== */
/* write/diff 面板：卡片自身是浅底，别在里面强制白字 */
body[data-dsh-sparxie] [data-inspect-scope][data-variant=write]{
  background:transparent!important;
}
body[data-dsh-sparxie] [data-inspect-scope][data-variant=write] :is([data-diff],[data-diff] *,.ofY3lq_line,.ofY3lq_body,.ofY3lq_line *){
  color:var(--spk-text-primary)!important;
}
/* 发送瞬间的占位泡泡：用主题气泡色，不再闪白块 */
body[data-dsh-sparxie] [data-submission-echo],
body[data-dsh-sparxie] [data-chat-flow-kind=user]:empty{
  background:linear-gradient(90deg,rgba(var(--spk-space),.90),rgba(var(--spk-space),.80))!important;
  border-radius:var(--spk-shape);
  color:#fff!important;
  transition:none;
}

/* ===== v1.0.20：展示文件卡是浅色纸张组件，昼夜都用深字 ===== */
body[data-dsh-sparxie] :is([data-presented-file],[data-presented-files-row],[data-presented-file] *,[data-presented-files-row] *){
  color:#1b1620!important;
  text-shadow:none!important;
}
/* 卡片自身的图标/次要文字别被压成纯黑，保留层次 */
body[data-dsh-sparxie] :is([data-presented-file],[data-presented-files-row]) :is([class*="_meta"],[class*="_secondary"],[class*="_subtitle"],[class*="_hint"]){
  color:#5c5560!important;
}

.rx-modes{display:grid;gap:9px}
.rx-mode-control{display:flex;flex-wrap:wrap;gap:8px}
.rx-mode-control .spk-btn[aria-pressed="true"]{background:var(--rx-brand,#874267);color:var(--rx-on-brand,#fff8fc)}
body[data-dsh-sparxie] .spk-page{
  --spk-text-primary:var(--rx-label);
  --spk-text-secondary:var(--rx-secondary);
  --spk-text-tertiary:var(--rx-muted);
  --spk-surface:var(--rx-glass);
  --spk-surface-hover:var(--rx-hover);
  --spk-border:var(--rx-border);
  --spk-border-strong:var(--rx-line);
  --spk-accent:var(--rx-brand);
}
@media (max-width:900px){ body[data-dsh-sparxie] .rx-calligraphy{display:none} }

`;

    // ------------------------------------------------------------------ state
        // 假面放送室 · UI is projected onto existing DSH nodes; only the identity card and FX are ours.
    const foxArt = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" stroke-linejoin="round">
      <path fill="#fff7ed" stroke="var(--spk-edge,#582644)" stroke-width="3" d="M8 65Q10 22 25 3L43 24Q50 21 57 24L76 3Q90 19 92 65L77 76Q63 81 50 97Q37 81 23 76Z"/>
      <path fill="#d82046" d="M50 24L57 25 76 5Q89 24 90 64L76 75Q62 80 50 95Z"/>
      <path fill="#281529" d="M15 38Q17 19 25 10L35 26Q23 27 15 38M85 38Q83 19 75 10L65 26Q77 27 85 38M46 87L50 91 54 87 51 86Z"/>
      <path stroke="var(--spk-edge,#ffc665)" stroke-width="2.5" d="M24 13Q24 26 32 22Q35 18 31 17M76 13Q76 26 68 22Q65 18 69 17"/>
      <path class="spk-eyes" fill="#2b182e" d="M14 52C25 64 36 49 45 68C34 61 21 71 14 52M86 52C75 64 64 49 55 68C66 61 79 71 86 52"/>
      <path fill="#dd1d46" d="M21 43Q38 45 43 57L30 50ZM24 69Q42 66 45 81L37 73Z"/>
      <path fill="#fff1ed" d="M79 43Q62 45 57 57L70 50ZM76 69Q58 66 55 81L63 73Z"/>
      <path fill="#fff6ed" stroke="#b37944" stroke-width="2" d="M50 23Q60 27 57 33Q70 36 57 42Q60 50 50 47Q40 50 43 42Q30 36 43 33Q40 27 50 23Z"/>
      <path fill="#d82046" d="M50 27L53 34 60 36 53 39 50 46 47 39 40 36 47 34Z"/>
      <path fill="#301323" d="M47 48L50 56 53 48M48 37L50 34 52 37 50 39Z"/>
      <g fill="#fabe60" stroke="#a1283d" stroke-width="2"><circle cx="10" cy="65" r="5"/><circle cx="90" cy="65" r="5"/></g>
    </svg>`;
    // 白天用的玩偶徽记（抠绿幕后的透明 PNG，内联）
    const plushArt = "data:image/png;base64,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";

    function Fox({variant,size}) {
      // 白天显示玩偶徽记，黑夜显示狐狸面具；两者都在 DOM 里，由 CSS 按 data-dsh-sparxie 切换
      return h('span',{className:'spk-fox spk-fox--'+variant,'aria-hidden':true,
        style:size?{width:size,height:size}:undefined},
        h('span',{className:'spk-fox-svg',dangerouslySetInnerHTML:{__html:foxArt}}),
        h('img',{className:'spk-fox-plush',src:plushArt,alt:''}));
    }
    function studioCards(d,commit,local){
      const toggle=(key,title,hint)=>h(Row,{key,title,hint,control:h(Toggle,{label:title,checked:d[key],onChange:next=>commit({decoration:{[key]:next}})})});
      return [
        h('div',{key:'broadcast',className:'spk-card'},[
          toggle('broadcast','直播间布局','短消息靠左显示，宽屏时自动压缩输入栏。'),
          toggle('reader','自动阅读面板','长篇回复、表格和代码块使用独立衬底。'),
          toggle('badge','主播身份牌','显示狐面、角色名和右上角固定的 999+ 观看人数装饰。'),
          toggle('status','直播状态','生成回复时显示 ON AIR。')
        ]),
        h('div',{key:'effects',className:'spk-card'},[
          toggle('motion','主题动效','控制界面动画，开屏可单独设置。'),
          h(Slider,{key:'intensity',label:'动效强度',min:1,max:3,step:1,unit:'',hint:'调整常驻粒子与点击粒子的数量。',value:d.intensity,format:n=>['','轻柔','标准','热烈'][n],
            onInput:intensity=>local({decoration:{...store.value.decoration,intensity}}),onCommit:intensity=>saveSoon({decoration:{intensity}})}),
          toggle('clicks','点击特效','白天掉落像素碎片，夜间溅出金色火星。'),
          toggle('economy','低性能模式','关闭粒子、动效与大面积玻璃模糊。')
        ])
      ];
    }
    const body=document.body;
    function clearStudioScope(){
      for(const key of body.getAttributeNames()) if(key.startsWith('data-spk-')||key===SKIN_ATTR) body.removeAttribute(key);
      for(const key of Array.from(body.style)) if(key.startsWith('--spk-')) body.style.removeProperty(key);
    }
    function canAnimate(){
      const d=store.value.decoration;
      return store.value.enabled && d.motion && !d.economy && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    function burst(x,y,kind){
      if(!canAnimate() || !Number.isFinite(x+y))return;
      const night=fanPhase()==='night', count=store.value.decoration.intensity*(kind==='finish'?6:3);
      const host=document.querySelector('.spk-effects');
      if(!host)return;
      for(let i=0;i<count && host.childElementCount<36;i++){
        const item=document.createElement('i'), r=(kind==='finish'?34:12)+Math.random()*28;
        const angle=i/count*Math.PI*2;
        item.className='spk-bit';
        item.style.cssText='left:'+x+'px;top:'+y+'px;color:'+((night?['#ffeead','#ffd16e','#ff8775']:['#f875be','#75f5ff','#9770ff'])[i%3]);
        item.textContent=kind==='send'?(night?'✿':'♥'):kind==='finish'?(night?'✧':'✦'):(night?'✦':'▪');
        host.append(item);
        const anim=item.animate([{opacity:1,transform:'translate(-50%,-50%) scale(.7)'},{opacity:0,transform:'translate('+Math.cos(angle)*r+'px,'+(kind==='send'?-65-i*4:Math.sin(angle)*r)+'px) rotate(85deg) scale(1.15)'}],{duration:kind==='click'?480:930,easing:'cubic-bezier(.1,.6,.3,1)'});
        anim.onfinish=anim.oncancel=()=>item.remove();
      }
    }
    function emitEntrance(){
      const host=document.querySelector('.spk-effects');
      if(!host||!canAnimate())return;
      if(fanPhase()==='night')burst(innerWidth*.32, innerHeight*.34,'finish');
      else host.animate([{boxShadow:'inset 0 0 0 #0000'},{boxShadow:'inset 0 0 34px #57edff88'},{boxShadow:'inset 0 0 0 #0000'}],{duration:670});
    }
    function switchFX(host){
      if(!canAnimate())return;
      const night=fanPhase()==='night';
      // 扫描线故障：保留原效果，只在切回白天时播（和原来一致）
      if(!night){
        const glitch=document.createElement('div');
        glitch.className='spk-glitch';
        host.append(glitch);
        const g=glitch.animate([{transform:'translate(-25%)',opacity:0},{transform:'translate(4%)',opacity:.44},{transform:'translate(-10%)',opacity:.22},{opacity:0}],{duration:320,easing:'steps(6)'});
        g.onfinish=g.oncancel=()=>glitch.remove();
      }
      // 面具/玩偶：切到夜里 左→右；切回白天 右→左（同一套动效，方向相反）
      const fx=document.createElement('div');
      fx.className='spk-sweep';
      // 切到黑夜：面具；切回白天：玩偶（两只吉祥物）
      fx.innerHTML = night ? foxArt : '<img class="spk-sweep-img" src="'+plushArt+'" alt="">';
      host.append(fx);
      const sweep=night
        ?[{transform:'translateX(-20vw) rotate(-23deg)',opacity:0},{opacity:.85},{transform:'translateX(110vw) rotate(20deg)',opacity:0}]
        :[{transform:'translateX(110vw) rotate(20deg)',opacity:0},{opacity:.85},{transform:'translateX(-20vw) rotate(-23deg)',opacity:0}];
      const run=fx.animate(sweep,{duration:760,easing:'ease'});
      run.onfinish=run.oncancel=()=>fx.remove();
    }
    function studioLifecycle(el){
      let dispose;
      const onChange=()=>{
        const enabled=store.value.ready&&store.value.enabled;
        if(enabled&&!dispose)dispose=mountStudio(el);
        if(!enabled&&dispose){dispose();dispose=null;}
      };
      const off=store.subscribe(onChange);onChange();
      return ()=>{off();dispose?.();clearStudioScope()};
    }
    function mountStudio(el){
      let frame=0, lastPhase=fanPhase(), previousSession, wasRunning=false, lastUser, pendingSend=false;
      const effects=document.createElement('div');
      effects.className='spk-effects';effects.setAttribute('aria-hidden','true');
      body.append(effects);
      const badge=document.createElement('div');
      badge.className='spk-channel';badge.setAttribute('aria-hidden','true');
      badge.innerHTML='<div class="spk-avatar">'+foxArt+'<img class="spk-avatar-plush" src="'+plushArt+'" alt="">'+'</div><div><b></b><small><strong></strong><em></em></small></div>';
      const audience=document.createElement('div');
      audience.className='spk-audience';
      audience.setAttribute('aria-hidden','true');
      audience.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12Q12 -2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/></svg><b>999+</b><span>人观看</span>';
      function removeBadges(){badge.remove();audience.remove()}
      const label=badge.querySelector('b'), indicator=badge.querySelector('strong'), latin=badge.querySelector('em');
      const stopMain=watchMainReturn(el);
      const stopPhase=watchFanPhase();
      let oldScreen, wasHome;
      const visibility=()=>body.toggleAttribute('data-spk-paused',document.hidden);
      document.addEventListener('visibilitychange',visibility);visibility();
      const schedule=()=>{if(!frame&&!document.hidden)frame=requestAnimationFrame(sync)};
      const resize=new ResizeObserver(schedule);
      let observed=[];
      function watch(nodes){
        const targets=nodes.filter(Boolean);
        if(targets.length===observed.length&&targets.every((n,i)=>n===observed[i]))return;
        resize.disconnect();targets.forEach(n=>resize.observe(n));observed=targets;
      }
      function set(node,name,v){
        if(node&&node.getAttribute(name)!==v) node.setAttribute(name,v);
      }
      function setLabel(node,v){if(node.textContent!==v)node.textContent=v}
      function clearLayout(){
        for(const key of ['screen','flat','long','flow','air','mode','motion','economy','read','row','input','bar']){
          const attr='data-spk-'+key;
          for(const n of document.querySelectorAll('['+attr+']'))n.removeAttribute(attr);
        }
      }
      function layoutComposer(card,region,editor,on){
        if(!card||!region)return;
        const row=card.querySelector(':scope > [class*="_row"]');
        const field=editor && Array.from(card.children).find(child=>child.contains(editor));
        if(!row||!field||!editor||row===field)return;
        set(row,'data-spk-row','');set(field,'data-spk-input','');
        const room=card.closest('[data-composer-seat]')?.clientWidth||region.clientWidth;
        const line=parseFloat(getComputedStyle(editor).lineHeight)||24;
        const attachments=card.querySelector('[data-slot="conversation.input.attachments"]');
        const hasFile=attachments&&Array.from(attachments.querySelectorAll('*')).some(n=>n.offsetHeight>0);
        const hasOther=hasFile||Array.from(card.children).some(n=>n!==row&&n!==field&&!n.hasAttribute('data-composer-overlay')&&n.offsetHeight>1);
        const extra=row.querySelector('[data-slot="conversation.input.left"] button,[data-slot="conversation.input.right"] button,[data-slot="conversation.input.plan"] button')||card.querySelector('[data-composer-chip],[data-composer-quote],[data-composer-text-ref],[data-composer-composing], [data-queue-dock]')||row.querySelector('[class*="activityExpanded"]');
        const maxLine=Math.max(region.dataset.contentPhase==='hero'?52:36,line+12);
        const multiline=editor.scrollHeight>maxLine||editor.querySelector('br:not(:only-child),p+p')||
          (editor.innerText.includes('\n')&&editor.innerText.trim().length>0);
        const allow=on&&room>=1000&&!hasOther&&!extra&&!multiline;
        if(!on){card.removeAttribute('data-spk-flat');card.removeAttribute('data-spk-bar');return;}
        const prior=card.hasAttribute('data-spk-flat');
        if(!allow || (!prior&&card.dataset.spkBar===String(room))){
          if(prior&&multiline)set(card,'data-spk-bar',String(room));
          card.removeAttribute('data-spk-flat');
          if(!multiline||!editor.textContent.length)card.removeAttribute('data-spk-bar');
          return;
        }
        set(card,'data-spk-flat','');
        if(field.clientWidth<280||editor.scrollHeight>maxLine||row.scrollWidth>row.clientWidth+3||row.offsetHeight>56||card.scrollWidth>card.clientWidth+3){
          card.removeAttribute('data-spk-flat');
          set(card,'data-spk-bar',String(room));
        }else card.removeAttribute('data-spk-bar');
      }
      const readFlags=new WeakMap();
      function readNode(node,enabled){
        if(!enabled){node.removeAttribute('data-spk-long');return}
        const complex=node.querySelector('pre,table,ul ul,ol ol,ul ol,ol ul,li:nth-child(4),[data-markdown-fence], [class*="codeBlock"]');
        const markdown=node.querySelector('[class*="_markdown"]')||node;
        const long=!!complex||Array.from(markdown.textContent.trim().slice(0,362)).length>180;
        if(long!==readFlags.get(node)||long!==node.hasAttribute('data-spk-long')){
          node.toggleAttribute('data-spk-long',long);readFlags.set(node,long);
        }
      }
      function sync(){
        frame=0;
        if(!body.hasAttribute(BODY_ATTR))return;
        const d=store.value.decoration, phase=fanPhase(), night=phase==='night';
        const sidebar=document.querySelector('[data-slot="sidebar"]');
        // Slot wrappers use display:contents. Measure the shared footer, including
        // plugin actions, account controls and any host notices above the account.
        const footSlot=sidebar?.querySelector('[data-slot="sidebar.footer.action"],[data-slot="sidebar.settings"]');
        const footer=footSlot?.closest('[class*="_footArea"]')??footSlot?.parentElement?.parentElement;
        const footBox=footer?.getBoundingClientRect();
        const footInset=footBox?.height?Math.ceil(window.innerHeight-footBox.top):96;
        body.style.setProperty('--spk-foot-inset',Math.max(0,footInset)+'px');
        const width=sidebar?.getBoundingClientRect().width||sidebar?.firstElementChild?.getBoundingClientRect().width||document.querySelector('[data-conversation-content]')?.getBoundingClientRect().left||0;
        body.style.setProperty('--spk-side-w',Math.round(width)+'px');
        set(body,'data-spk-side',width<150?'narrow':'wide');
        set(body,'data-spk-motion',canAnimate()?'yes':'no');
        set(body,'data-spk-economy',d.economy?'yes':'no');
        if(lastPhase!==phase){switchFX(effects);lastPhase=phase}
        const region=[...document.querySelectorAll('[data-conversation-content]:not([data-conversation-variant="embedded"])')].find(n=>n.clientWidth&&n.clientHeight&&!n.closest('[hidden],[inert]'));
        const card=region?.querySelector('[data-composer-card]'),editor=card?.querySelector('[contenteditable=true]');
        watch([region,card,editor,sidebar,footer,sidebar?.firstElementChild]);
        if(!region||!card){removeBadges();body.removeAttribute('data-spk-screen');body.removeAttribute('data-spk-air');return}
        const flow=region.querySelector('[data-chat-flow]');
        const session=region.getAttribute('data-conversation-session');
        const active=!!(flow&&flow.querySelector('[data-chat-node-key],[data-chat-group-key]'));
        const home=region.dataset.contentPhase==='hero';
        if(wasHome===false&&home&&canAnimate()){
          el.animate([{transform:'scale(1.085)',opacity:.62},{transform:'scale(1)',opacity:1}],{duration:900,easing:'ease-out'});
          emitEntrance();
        }
        wasHome=home;
        if(oldScreen!==region){oldScreen=region;queueOverlayClear();}
        const running=!!region.querySelector('[data-chat-running]:not([data-holding]),[data-streaming="true"]');
        const user=flow?.querySelectorAll('[data-chat-flow-kind="user"]');
        const last=user?.[user.length-1]?.getAttribute('data-chat-node-key');
        if(previousSession!==session)pendingSend=false;
        if(last&&lastUser!==last&&(previousSession===session||!previousSession||running))pendingSend=true;
        if(running&&pendingSend){
          const rect=card.getBoundingClientRect();
          burst(rect.right-45,rect.top,'send');
          pendingSend=false;
        }
        if(previousSession===session&&wasRunning&&!running&&active){
          const rect=card.getBoundingClientRect();
          burst(rect.left+100,rect.top-36,'finish');
        }
        wasRunning=running;previousSession=session;lastUser=last;
        set(body,'data-spk-screen',active?'chat':'home');
        set(body,'data-spk-air',running&&d.status?'on':'off');
        set(region,'data-spk-mode',d.broadcast?'live':'base');
        layoutComposer(card,region,editor,d.broadcast);
        if(d.badge&&region.clientWidth>=480&&region.clientHeight>365){
          if(badge.parentElement!==region)region.append(badge);
          if(audience.parentElement!==region)region.append(audience);
          setLabel(label,night?'花火夜话':'火花放送中');
          setLabel(latin,night?'SPARKLE / DSH':'SPARXIE / DSH');
          if(indicator.hidden===d.status)indicator.hidden=!d.status;
          setLabel(indicator,running?'● ON AIR':'◆ LIVE');
        }else removeBadges();
        if(!flow)return;
        set(flow,'data-spk-flow',d.broadcast?'live':'base');
        const answers=flow.querySelectorAll('[data-chat-flow-kind="assistant-step"]:not([data-chat-group-part="reasoning"])');
        for(const node of answers){
          if(!readFlags.has(node)||!d.reader)readNode(node,d.reader);
          if(!d.reader)readFlags.delete(node);
        }
        set(region,'data-spk-read',answers.length&&answers[answers.length-1].hasAttribute('data-spk-long')?'yes':'no');
      }
      const mutation=new MutationObserver(records=>{
        for(const rec of records){
          const n=rec.target.nodeType===1?rec.target:rec.target.parentElement;
          if(!n||n.closest('.spk-effects,.spk-channel'))continue;
          const response=n.closest('[data-chat-flow-kind="assistant-step"]');
          if(response)readFlags.delete(response);
          if(n.closest('[data-composer-input],[contenteditable]'))n.closest('[data-composer-card]')?.removeAttribute('data-spk-bar');
          schedule();
        }
      });
      mutation.observe(body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-streaming','data-holding','data-composer-composing','data-content-phase','data-conversation-session','hidden']});
      function click(e){
        if(!canAnimate()||e.target.closest('.spk-opening,[role=dialog],.spk-page'))return;
        const fox=e.target.closest('.spk-avatar,.spk-fox');
        if(fox)fox.animate([{rotate:'0deg'},{rotate:fanPhase()==='night'?'18deg':'-24deg'},{rotate:'0deg'}],{duration:480});
        if(store.value.decoration.clicks)burst(e.clientX,e.clientY,'click');
      }
      const media=matchMedia('(prefers-reduced-motion: reduce)');
      const pause=()=>{effects.replaceChildren();schedule()};
      media.addEventListener('change',pause);
      document.addEventListener('visibilitychange',pause);
      document.addEventListener('pointerdown',click,true);
      const unsubscribe=store.subscribe(schedule);
      sync();
      return ()=>{
        unsubscribe();stopMain();stopPhase();mutation.disconnect();
        document.removeEventListener('visibilitychange',visibility);
        clearTimeout(overlayTick);overlayTick=null;restoreCleared();resize.disconnect();
        document.removeEventListener('pointerdown',click,true);
        document.removeEventListener('visibilitychange',pause);
        media.removeEventListener('change',pause);cancelAnimationFrame(frame);
        clearLayout();removeBadges();effects.remove();
        body.style.removeProperty('--spk-foot-inset');
        body.style.removeProperty('--spk-side-w');
        document.querySelector('.spk-opening')?.dispatchEvent(new Event('spk-close'));
      };
    }

    const store = {
      value: {
        rev: 0,
        themeMode: 'auto',
        ready: false,
        enabled: true,
        background: {
          current: '',
          dim: { light: 0.12, dark: 0.18 },
          fit: 'cover',
          focus: { x: 50, y: 50 },
          zoom: 1,
          substrate: 0.25,
        },
        decoration: {
          petals: true,
          broadcast: true, reader: true, badge: true, status: true, motion: true, intensity: 2, clicks: true, economy: false,
          petalCount: 8,
          crownMark: true,
          heroCrown: true,
          seal: true,
          sealLatin: true,
          frame: true,
          figure: true,
          figureScale: 1,
          glass: 1,
          clarity: 55,
          figureOpacity: 0.62,
          figureInset: 0,
        },
        opening: { enabled: true, oncePerSession: false, sound: true, hasOpening: false, posterUrl: null },
        backgrounds: [],
        signature: { available: false },
        sidebarFigure: { current: '', custom: false, version: 0, options: [] },
        hero: { replace: true, headline: DEFAULT_HEADLINE, nightHeadline: '今晚的烟花，只为你绽放。' },
        upload: { state: 'idle', text: '' },
        // 保存状态：idle / busy / saved / error
        save: { state: 'idle', text: '' },
        // 「检查遮挡层」的输出
        probe: [],
      },
      listeners: new Set(),
      set(patch) {
        this.value = { ...this.value, ...patch };
        for (const listener of this.listeners) {
          try {
            listener();
          } catch (error) {
            console.warn('[sparxie] listener failed', error);
          }
        }
      },
      subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
      },
    };

    async function api(path, init) {
      try {
        const response = await fetch(path, init);
        return await response.json();
      } catch (error) {
        console.warn('[sparxie] request failed', path, error);
        return null;
      }
    }

    /** 背景层与粒子的 DOM 句柄（effect 内建、effect 内拆）。 */
    let layer = null;

    function ensureLayer() {
      if (layer !== null) return layer;
      const el = document.createElement('div');
      el.className = 'spk-bg';
      el.setAttribute('aria-hidden', 'true');
      const first = document.createElement('div');
      first.className = 'spk-bg-img';
      first.dataset.active = '1';
      const second = document.createElement('div');
      second.className = 'spk-bg-img';
      const veil = document.createElement('div');
      veil.className = 'spk-bg-veil';
      // 阅读衬底压在色纱之上：正文那一侧再厚一点，画的那一侧保持通透
      const read = document.createElement('div');
      read.className = 'spk-bg-read';
      const petals = document.createElement('div');
      petals.className = 'spk-petals';
      el.append( first, second, veil, read, petals);
      document.body.appendChild(el);
      layer = { el, front: first, back: second, petals };
      return layer;
    }

    /** 交叉淡入换图。 */
    function setImage(url) {
      if (layer === null) return;
      if (!url) {
        layer.front.style.backgroundImage = '';
        layer.back.style.backgroundImage = '';
        return;
      }
      const target = `url("${url}")`;
      if (layer.front.style.backgroundImage === target) return;
      layer.back.style.backgroundImage = target;
      layer.back.dataset.active = '1';
      layer.front.dataset.active = '0';
      const swap = layer.front;
      layer.front = layer.back;
      layer.back = swap;
    }

    function watchMainReturn(background) {
      if (typeof background.animate !== 'function') return () => {};
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      let visible = false;
      let frame = 0;
      let animation;

      function sync() {
        frame = 0;
        const main = document.querySelector('[data-composer-card], [data-conversation-scroll]');
        const covered = [...document.querySelectorAll('[role="dialog"], .spk-page,.spk-opening')]
          .some((dialog) => dialog.getClientRects().length > 0 && !dialog.closest('[hidden], [aria-hidden="true"]'));
        const returning = !document.hidden && document.hasFocus() && !covered &&
          !!main?.getClientRects().length && !main.closest('[hidden], [inert], [aria-hidden="true"]');
        if (returning && !visible && document.body.hasAttribute(BODY_ATTR) && !reduceMotion.matches && store.value.decoration.motion && !store.value.decoration.economy) {
          animation?.cancel();
          emitEntrance();
          animation = background.animate([
            { transform: 'scale(1.085)', opacity: .58 },
            { transform: 'scale(1.035)', opacity: 1, offset: .52 },
            { transform: 'scale(1)', opacity: 1 },
          ], { duration: 1050, easing: 'cubic-bezier(.2,.7,.25,1)' });
        }
        visible = returning;
      }

      function schedule() {
        if (!frame) frame = window.requestAnimationFrame(sync);
      }

      const observer = new MutationObserver(schedule);
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'inert', 'aria-hidden', 'data-state'],
      });
      document.addEventListener('visibilitychange', schedule);
      window.addEventListener('focus', schedule);
      window.addEventListener('blur', schedule);
      reduceMotion.addEventListener('change', cancelMotion);
      schedule();

      function cancelMotion() {
        if (reduceMotion.matches) animation?.cancel();
      }

      return () => {
        observer.disconnect();
        window.cancelAnimationFrame(frame);
        animation?.cancel();
        document.removeEventListener('visibilitychange', schedule);
        window.removeEventListener('focus', schedule);
        window.removeEventListener('blur', schedule);
        reduceMotion.removeEventListener('change', cancelMotion);
      };
    }

    // ---------------------------------------------------------- 遮挡层治理
    /**
     * DSH NEXT 会把浅色底铺在比以前更多的容器上，而且类名不在我们的已知清单里。
     * 与其继续猜选择器，不如在运行时顺着「主列 → body」的祖先链走一遍：
     *   · 任何不透明的底色都清成 transparent（记住原值，卸载时还原）；
     *   · 任何 backdrop-filter 也一起关掉（它就是"糊"的另一半来源）；
     *   · 把看到的东西列出来，设置页里可见，方便核对到底是谁画的。
     */
    const ALPHA_RE = /rgba?\(([^)]+)\)/

    function alphaOf(color) {
      if (typeof color !== 'string' || color === '' || color === 'transparent') return 0
      const match = ALPHA_RE.exec(color)
      if (match === null) return 1
      const parts = match[1].split(/[ ,/]+/).filter(Boolean)
      return parts.length >= 4 ? Number(parts[3]) : 1
    }

    function columnRoot() {
      return (
        document.querySelector('[data-conversation-variant="main"] [data-conversation-scroll]') ??
        document.querySelector('[data-conversation-content][data-conversation-variant="main"]') ??
        document.querySelector('[data-slot="conversation"]') ??
        document.querySelector('[data-conversation-scroll]') ??
        null
      )
    }

    /** 列出祖先链上所有"会画一层"的节点。 */
    function probeOverlays() {
      const rows = []
      if (typeof window.getComputedStyle !== 'function') return rows
      const start = columnRoot()
      // 从主列自身开始：它的底色往往就是"白一层"的来源
      let node = start
      const push = (el) => {
        if (el === null || el === undefined) return
        const cs = window.getComputedStyle(el)
        const bg = cs.backgroundColor
        const backdrop = cs.backdropFilter
        const filter = cs.filter
        const opacity = Number(cs.opacity)
        const paints =
          alphaOf(bg) > 0.02 ||
          (backdrop !== '' && backdrop !== 'none') ||
          (filter !== '' && filter !== 'none') ||
          (Number.isFinite(opacity) && opacity < 0.99)
        if (!paints) return
        rows.push({
          el,
          label: `${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).trim().split(/\s+/).slice(0, 2).join('.') : ''}`,
          bg,
          alpha: alphaOf(bg),
          backdrop: backdrop === 'none' ? '' : backdrop,
          filter: filter === 'none' ? '' : filter,
          opacity,
        })
      }
      while (node !== null && node !== document.documentElement) {
        push(node)
        node = node.parentElement
      }
      return rows
    }

    /** 已清掉的节点：{el, bg, backdrop} —— 卸载时按原值还原。 */
    let clearedNodes = []

    function restoreCleared() {
      for (const item of clearedNodes) {
        for (const { key, previous, priority, replacement } of item.styles) {
          const style = item.el.style;
          if (style.getPropertyValue(key) !== replacement || style.getPropertyPriority(key) !== 'important') continue;
          if (previous) style.setProperty(key, previous, priority);
          else style.removeProperty(key);
        }
      }
      clearedNodes = []
    }

    /** 清一次祖先链；可重复调用（幂等）。 */
    function syncOverlayClear() {
      if (document.body === null) return []
      const rows = probeOverlays()
      // 没有图 / 关掉主题时不要把宿主底色清掉：那会变成"透明到没有底"
      // current 为空时仍会按昼夜选用内置图片，与 applyToDom 保持一致。
      if (store.value.enabled === false || !fanBackground(store.value)) {
        restoreCleared()
        return rows
      }
      for (const row of rows) {
        const already = clearedNodes.some((item) => item.el === row.el)
        if (already) continue
        const styles = []
        const set = (key, replacement) => {
          const style = row.el.style;
          styles.push({ key, replacement, previous: style.getPropertyValue(key), priority: style.getPropertyPriority(key) });
          style.setProperty(key, replacement, 'important');
        };
        if (row.alpha > 0.02) set('background-color', 'transparent')
        if (row.backdrop !== '') {
          const cs = window.getComputedStyle(row.el)
          set('backdrop-filter', 'none');
          if (cs.webkitBackdropFilter !== undefined && row.el.style.getPropertyValue('-webkit-backdrop-filter') !== 'none') {
            set('-webkit-backdrop-filter', 'none');
          }
        }
        if (styles.length) clearedNodes.push({ el: row.el, styles })
      }
      return rows
    }

    /** 把检测结果整理成设置页能显示的文字。 */
    function describeProbe(rows) {
      return rows.map((row) => {
        const bits = [`bg:${row.bg}`]
        if (row.backdrop !== '') bits.push(`backdrop:${row.backdrop}`)
        if (row.filter !== '') bits.push(`filter:${row.filter}`)
        if (row.opacity < 0.99) bits.push(`opacity:${row.opacity}`)
        return `${row.label}  ${bits.join('  ')}`
      })
    }

    /** 合并短时间内的多次请求，避免拖动滑杆时反复读计算样式。 */
    let overlayTick = null
    function queueOverlayClear() {
      if (overlayTick !== null) return
      overlayTick = setTimeout(() => {
        overlayTick = null
        try {
          syncOverlayClear()
        } catch (error) {
          console.warn('[sparxie] overlay clear failed', error)
        }
      }, 120)
    }

    /** 粒子数量按设定增删。 */
    function setPetals(on, count) {
      if (layer === null) return;
      const want = on ? Math.max(0, Math.min(14, count)) : 0;
      const host = layer.petals;
      while (host.childElementCount > want) host.lastElementChild.remove();
      while (host.childElementCount < want) {
        const span = document.createElement('span');
        span.className = 'spk-petal rx-star';
        span.style.setProperty('--rx-star-time', (16 + (host.childElementCount * 5) % 13) + 's');
        host.appendChild(span);
      }
    }

    /** 只把快照投影到文档（不碰 store）：本地预览与服务器回读共用这一段。 */
    function applyToDom(value) {
      const body = document.body;
      if (!body) return;
      // 总开关关掉时整层撤掉：只翻 skin 会让背景、粒子、落款继续留着
      if (value.enabled === false || !value.rev) {
        body.removeAttribute(BODY_ATTR);
        clearStudioScope(); restoreCleared(); setPetals(false,0); setImage(null); return;
      } else {
        body.setAttribute(BODY_ATTR, fanPhase(value.themeMode));
        body.setAttribute(SKIN_ATTR, 'on');
      }
      body.toggleAttribute('data-spk-custom', !!value.sidebarFigure?.custom);
      const item = fanBackground(value);
      body.setAttribute(BG_ATTR, item ? 'on' : 'off');
      body.setAttribute('data-spk-crown', value.decoration.crownMark ? 'on' : 'off');
      body.setAttribute('data-spk-hero', value.decoration.heroCrown ? 'on' : 'off');
      body.setAttribute('data-spk-seal', value.decoration.seal ? 'on' : 'off');
      body.setAttribute('data-spk-frame', value.decoration.frame ? 'on' : 'off');
      body.setAttribute('data-spk-figure', value.decoration.figure ? 'on' : 'off');
      body.setAttribute('data-spk-headline', value.hero?.replace === false ? 'off' : 'on');
      // 构图：适配方式、焦点、缩放、阅读衬底
      body.setAttribute('data-spk-fit', value.background.fit === 'contain' ? 'contain' : 'cover');
      body.setAttribute('data-spk-glass', String(value.decoration.glass ?? 1));
      // 通透度：0 最实、100 最透。
      // 只把"铺底"的 alpha 往下压，且留一个可读下限（0.78）：
      // 再透下去次要文字压在最花的画面上会掉到 3:1 左右，那就不是"清楚"而是"看不清"了。
      const clarity = Math.max(0, Math.min(100, Number(value.decoration.clarity ?? 55)));
      const alphaScale = 1.12 - (clarity / 100) * 0.34;
      body.style.setProperty('--spk-alpha-scale', String(Math.round(alphaScale * 1000) / 1000));
      // 越通透，字底下的光晕越实：面板让位给画，可读性由光晕接住
      body.style.setProperty('--spk-halo', String(Math.round((0.55 + (clarity / 100) * 0.45) * 1000) / 1000));
      const focus = value.background.focus ?? { x: 50, y: 50 };
      body.style.setProperty('--spk-focus-x', `${Math.round(focus.x)}%`);
      body.style.setProperty('--spk-focus-y', `${Math.round(focus.y)}%`);
      body.style.setProperty('--spk-bg-zoom', String(value.background.zoom ?? 1));
      body.style.setProperty('--spk-read-strength', String(value.background.substrate ?? 0.5));
      body.style.setProperty('--spk-figure-o', String(value.decoration.figureOpacity ?? 0.62));
      body.style.setProperty('--spk-figure-inset', `${Math.round(value.decoration.figureInset ?? 0)}px`);
      // 文案进 CSS 字符串：JSON.stringify 会给它加引号并转义
      body.style.setProperty('--spk-headline', JSON.stringify(fanHeadline(value)));
      const figureVersion = value.sidebarFigure?.version ?? 0;
      body.style.setProperty('--spk-figure-scale', String(value.decoration.figureScale ?? 1));
      body.style.setProperty(
        '--spk-figure-url',
        !value.sidebarFigure?.custom ? 'url(/sparxie/portrait/' + fanPhase(value.themeMode) + ')' : figureVersion > 0 ? "url(/sparxie/sidebar-figure?v=" + figureVersion + ")" : "url(/sparxie/sidebar-figure)",
      );
      // 两档浓度各写一个变量，由 CSS 按明暗自己挑
      body.style.setProperty('--spk-dim-light', String(value.background.dim.light));
      body.style.setProperty('--spk-dim-dark', String(value.background.dim.dark));
      setImage(item?.url);
      setPetals(value.decoration.motion && !value.decoration.economy && value.decoration.petals, Math.min(14,Math.round(value.decoration.petalCount * value.decoration.intensity / 2)));
      // 有图就要保证图上面没有宿主铺的浅色底
      if (value.enabled !== false && item) queueOverlayClear();
      else restoreCleared();
    }

    /** 把一份快照投影到文档上，并同步 store。 */
    function project(value) {
      applyToDom(value);
      store.set({ ...value, ready: true });
    }

    // -------------------------------------------------------------- 开屏动画
    const OPENING_FLAG = 'sparxie:opening-played';
    let openingPlayed = false;

    function openingSeen() {
      try {
        return sessionStorage.getItem(OPENING_FLAG) === '1';
      } catch {
        return false;
      }
    }

    function markOpeningSeen() {
      try {
        sessionStorage.setItem(OPENING_FLAG, '1');
      } catch {
        // 存不了就每次都播，不影响功能
      }
    }

    /**
     * 播一次开屏动画。`force` 供设置页的「再看一次」用，绕过"每会话一次"。
     * 自动播放被拒、视频出错、按 Esc/空格/回车、点击、或播完 —— 任一情况都立即收尾。
     */
    function playOpening(opening, force = false) {
      if (openingPlayed && !force) return;
      if (!opening?.hasOpening || (!force && !opening.enabled)) return;
      if (!force && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (!force && opening.oncePerSession && openingSeen()) return;
      if (document.querySelector('.spk-opening') !== null) return;
      openingPlayed = true;

      const wrap = document.createElement('div');
      wrap.className = 'spk-opening';
      if (opening.posterUrl) wrap.style.backgroundImage = `url("${opening.posterUrl}")`;

      const video = document.createElement('video');
      video.className = 'spk-opening-video';
      video.src = `${ROUTE}/opening`;
      video.muted = true;
      video.autoplay = true;
      video.playsInline = true;
      video.preload = 'auto';
      if (opening.posterUrl) video.poster = opening.posterUrl;
      wrap.appendChild(video);
      document.body.appendChild(wrap);

      let done = false;
      let capTimer = null;
      /**
       * 退场：两种节奏。
       *   · 自然播完 → 先在最后那帧（白场）停一拍，再慢慢淡出，接进界面才不生硬；
       *   · 自己点掉 / 按 Esc → 不等，直接快速淡出，不然会觉得"点了没反应"。
       */
      const holdMs = 80;
      const fadeAutoMs = 640;
      const fadeUserMs = 180;
      const finish = (reason) => {
        if (done) return;
        done = true;
        if (capTimer !== null) clearTimeout(capTimer);
        window.removeEventListener('keydown', onKey, true);
        wrap.removeEventListener('click', onClick);
        markOpeningSeen();
        const userSkip = reason === 'user';
        const hold = userSkip ? 0 : holdMs;
        const fade = userSkip ? fadeUserMs : fadeAutoMs;
        // 停一拍时把最后一帧钉住，避免某些实现把画面收成黑
        const freeze = () => {
          try {
            video.pause();
          } catch (error) {
            void error;
          }
        };
        const startFade = () => {
          freeze();
          wrap.style.setProperty('--spk-opening-fade', `${fade}ms`);
          wrap.dataset.out = '1';
          setTimeout(() => wrap.remove(), fade + 200);
        };
        if (hold > 0) setTimeout(startFade, hold);
        else startFade();
      };
      wrap.addEventListener("spk-close", () => finish("user"), {once:true});
      const onClick = () => finish('user');
      const onKey = (event) => {
        const skipKey = event.key === 'Escape' || event.key === ' ' || event.key === 'Enter';
        if (!skipKey) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        finish('user');
      };

      video.addEventListener('canplay', () => {
        wrap.dataset.ready = '1';
      }, { once: true });
      /**
       * 兜底计时器：只在"视频卡住"时才该收尾。
       * 之前直接用 duration * 1000 + 2500，遇到 duration 还没解析出来（NaN）
       * 就会退化成 6 秒 —— 片长 18 秒时表现为"没播完就结束了"。
       * 现在：拿不到可信时长就按 90 秒兜底，并在 durationchange 时重新计算。
       */
      const armCap = () => {
        if (done) return;
        if (capTimer !== null) clearTimeout(capTimer);
        const seconds = Number(video.duration);
        const ms = Number.isFinite(seconds) && seconds > 1 ? seconds * 1000 + 5000 : 90000;
        capTimer = setTimeout(() => finish('auto'), Math.min(Math.max(ms, 10000), 90000));
      };
      video.addEventListener('loadedmetadata', armCap);
      video.addEventListener('durationchange', armCap);
      armCap();
      video.addEventListener('ended', () => { finish('auto'); setTimeout(emitEntrance,560); });
      video.addEventListener('error', () => finish('user'));
      wrap.addEventListener('click', onClick);
      window.addEventListener('keydown', onKey, true);
      const play = async (muted) => {
        if (done) return;
        video.muted = muted;
        try {
          await video.play();
        } catch {
          if (done) return;
          if (!muted) return play(true);
          finish('user');
        }
      };
      void play(!opening.sound);
    }

    async function load(options) {
      const result = await api(`${ROUTE}/state`);
      if (result?.ok) {
        project(result.value);
        
        // 开屏只在这里触发：保存设定与 409 重取都不该重播
        if (options?.silent !== true && result.value.enabled !== false) playOpening(result.value.opening);
      }
      return result;
    }

    /** 写回：必须带 rev；版本对不上时宿主会把最新快照交回来。 */
    /**
     * 组装一次完整快照。
     *
     * 立绘的"已选文件"只有一个来源：`sidebarFigure.current`。
     * 旧版另外维护了一个 `figure.current`，回读时永远拿到空值，
     * 于是"选完自定义立绘、再改粒子"会把它写回随包那张。
     */
    function snapshotPayload(current, patch) {
      return {
        rev: current.rev,
        themeMode: patch.themeMode ?? current.themeMode,
        enabled: patch.enabled ?? current.enabled,
        background: {
          ...current.background,
          ...(patch.background ?? {}),
          // dim / focus 必须深合并，否则缺的那半会落回默认
          dim: { ...current.background.dim, ...(patch.background?.dim ?? {}) },
          focus: { ...current.background.focus, ...(patch.background?.focus ?? {}) },
        },
        decoration: { ...current.decoration, ...(patch.decoration ?? {}) },
        opening: { ...current.opening, ...(patch.opening ?? {}) },
        hero: { ...current.hero, ...(patch.hero ?? {}) },
        figure: { current: patch.figure?.current ?? current.sidebarFigure?.current ?? '' },
      }
    }

    function setSave(state, text) {
      store.set({ ...store.value, save: { state, text } })
    }

    /**
     * 保存队列：同一时刻只有一个请求在飞。
     *
     * 并发写同一个 .tmp 会互相踩，而且后返回的旧快照会把新状态盖回去；
     * 409 表示 rev 过期 —— 先重取快照，再用新 rev 重放这一次的 patch。
     */
    let saveChain = Promise.resolve()

    function save(patch) {
      if (pendingTimer !== null) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
        mergePending(patch);
        patch = pendingPatch;
        pendingPatch = null;
      }
      const task = saveChain.catch(() => undefined).then(async () => {
        setSave('busy', '保存中…')
        let attempt = 0
        let pending = patch
        while (attempt < 2) {
          attempt += 1
          const current = store.value
          const result = await api(`${ROUTE}/state`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(snapshotPayload(current, pending)),
          })
          if (result?.value) project(result.value)
          if (result?.ok) {
            setSave('saved', '已保存')
            return result
          }
          const code = result?.error?.code
          if (code === 'stale' && attempt === 1) {
            // rev 过期：拿最新快照，再重放一次同样的修改（只重放一次）
            await load({ silent: true })
            continue
          }
          if (code === 'persist-failed') {
            setSave('error', '未保存：写不进设定文件，重启后会丢失')
            return result
          }
          setSave('error', `未保存：${code ?? '网络异常'}`)
          return result
        }
        return undefined
      })
      saveChain = task.catch(() => undefined)
      return task
    }

    async function downloadSettings() {
      if (pendingPatch !== null) {
        const result = await save({});
        if (!result?.ok) return;
      }
      await saveChain;
      const { rev, ...settings } = snapshotPayload(store.value, {});
      const { enabled, themeMode, background, decoration, opening, hero, figure } = settings;
      const { enabled: play, oncePerSession, sound } = opening;
      const config = { enabled, themeMode, background, decoration, opening: { enabled: play, oncePerSession, sound }, hero, figure };
      const file = new Blob([JSON.stringify({ format: CONFIG_FORMAT, settings: config }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'sparxie-theme-settings.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function importSettings(file) {
      try {
        if (file.size > 64 * 1024) throw new Error('文件太大，最大 64 KB');
        const input = JSON.parse(await file.text());
        const data = input?.settings;
        const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
        if (input?.format !== CONFIG_FORMAT || !isRecord(data) ||
            !['background', 'decoration', 'hero', 'opening', 'figure'].every((key) => isRecord(data[key])) ||
            typeof data.enabled !== 'boolean' || typeof data.background.current !== 'string' ||
            typeof data.figure.current !== 'string') throw new Error('请选择由假面放送室主题导出的配置');
        const current = store.value;
        const patch = { ...data, background: { ...data.background }, figure: { ...data.figure } };
        const missing = [];
        if (data.background.current && !current.backgrounds.some((item) => item.name === data.background.current)) {
          delete patch.background.current;
          missing.push('背景图');
        }
        if (data.figure.current && !current.sidebarFigure.options.some((item) => item.name === data.figure.current && item.origin === 'custom')) {
          delete patch.figure.current;
          missing.push('立绘');
        }
        const result = await save(patch);
        if (result?.ok) setSave('saved', missing.length ? '已导入，缺少的' + missing.join('和') + '沿用本机选择' : '配置已导入');
      } catch (error) {
        setSave('error', error instanceof SyntaxError ? '导入失败：JSON 格式错误' : '导入失败：' + error.message);
      }
    }

    // 滑杆用「合并 + 抖动抑制」：拖动过程只在停手后落一次盘。
    let pendingPatch = null;
    let pendingTimer = null;

    function mergePending(patch) {
      if (pendingPatch === null) {
        pendingPatch = { ...patch };
        return;
      }
      pendingPatch = {
        ...pendingPatch,
        ...patch,
        background: {
          ...(pendingPatch.background ?? {}), ...(patch.background ?? {}),
          dim: { ...(pendingPatch.background?.dim ?? {}), ...(patch.background?.dim ?? {}) },
          focus: { ...(pendingPatch.background?.focus ?? {}), ...(patch.background?.focus ?? {}) },
        },
        decoration: { ...(pendingPatch.decoration ?? {}), ...(patch.decoration ?? {}) },
      };
    }

    function saveSoon(patch) {
      mergePending(patch);
      if (pendingTimer !== null) clearTimeout(pendingTimer);
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        const merged = pendingPatch;
        pendingPatch = null;
        if (merged !== null) void save(merged);
      }, 220);
    }

    /** 读成 data URL：上传走这条路，Host 只认 data URL。 */
    function toDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error('read-failed'));
        reader.readAsDataURL(file);
      });
    }

    /**
     * 上传前先规整：大图缩到 2560 宽并转 WebP。
     * 用户随手拍/截的图动辄十几 MB，直接传会撞上 Host 的体积上限。
     */
    async function normalizeImage(file) {
      try {
        if (typeof createImageBitmap !== 'function') return file;
        const bitmap = await createImageBitmap(file);
        const max = 2560;
        const scale = Math.min(1, max / bitmap.width);
        const small = scale === 1 && file.size <= 3 * 1024 * 1024;
        if (small && (file.type === 'image/webp' || file.type === 'image/avif')) {
          bitmap.close?.();
          return file;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close?.();
        if (context === null) return file;
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
        if (blob === null) return file;
        const name = `${file.name.replace(/\.[^.]+$/, '') || 'upload'}.webp`;
        return new File([blob], name, { type: 'image/webp' });
      } catch {
        // 规整失败就原样上传，交给 Host 的白名单与体积上限把关
        return file;
      }
    }

    /** 把 Host 的错误码翻成人话。 */
    function uploadErrorText(result) {
      const code = result?.error?.code;
      if (code === 'unsupported-type') return '不支持的图片格式（只收 webp / png / jpeg / avif / gif）';
      if (code === 'too-large') return '图片太大，上限 12 MB';
      if (code === 'bad-image') return '图片数据无法解析';
      if (code === 'not-custom') return '只能删除自己上传的图';
      if (code === undefined) return '服务器没有响应这条路由——插件可能还没重启（Host 半需要完全退出 DSH 再打开）';
      return code;
    }

    function setUpload(state, text) {
      store.set({ ...store.value, upload: { state, text } });
    }

    /** 传一张图上去：先规整，再上传，最后把结果说清楚。 */
    async function uploadBackground(file) {
      setUpload('busy', `正在处理 ${file.name}…`);
      try {
        const prepared = await normalizeImage(file);
        const dataUrl = await toDataUrl(prepared);
        const result = await api(`${ROUTE}/backgrounds/upload`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: prepared.name, dataUrl }),
        });
        if (result?.ok) {
          project(result.value);
          setUpload('ok', `已上传并启用：${result.value.background.current}`);
          return result;
        }
        setUpload('error', `上传失败：${uploadErrorText(result)}`);
        return result;
      } catch (error) {
        setUpload('error', `上传失败：${error instanceof Error ? error.message : error}`);
        return null;
      }
    }

    /** 删一张自传的图。 */
    async function removeBackground(name) {
      const result = await api(`${ROUTE}/backgrounds/remove`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (result?.value) project(result.value);
      return result;
    }

    // ------------------------------------------------------- 侧栏立绘（自传）
    let figureStatus = { state: 'idle', text: '' };

    function setFigureStatus(state, text) {
      figureStatus = { state, text };
      store.set({ ...store.value });
    }

    /** 传一张侧栏立绘：和背景图同一套规整流程，落到 Background-custom/sidebar-figure.*。 */
    async function uploadFigure(file) {
      setFigureStatus('busy', '正在处理…');
      try {
        const prepared = await normalizeImage(file);
        const dataUrl = await toDataUrl(prepared);
        const result = await api(`${ROUTE}/sidebar-figure/upload`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: prepared.name, dataUrl }),
        });
        if (result?.ok) {
          project(result.value);
          setFigureStatus('ok', '已换成你上传的立绘');
          return result;
        }
        setFigureStatus('error', `上传失败：${uploadErrorText(result)}`);
        return result;
      } catch (error) {
        setFigureStatus('error', `上传失败：${error instanceof Error ? error.message : error}`);
        return null;
      }
    }

    /** 删掉库里的一张立绘；删的是当前那张就回落到随包。 */
    async function removeFigure(name) {
      setFigureStatus('busy', '正在删除…');
      const result = await api(`${ROUTE}/sidebar-figure/remove`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (result?.ok) {
        project(result.value);
        setFigureStatus('ok', `已删除 ${name}`);
      } else {
        setFigureStatus('error', `删除失败：${uploadErrorText(result)}`);
      }
      return result;
    }

    // ------------------------------------------------------------- components
    function useStoreValue() {
      const [value, setValue] = React.useState(store.value);
      React.useEffect(() => store.subscribe(() => setValue({ ...store.value })), []);
      return value;
    }

    /** 四角金线的一段：外圈 1px + 内圈 0.5px + 角上菱形。 */
    function frameCorner() {
      return h('svg', { viewBox: '0 0 40 40', fill: 'none', 'aria-hidden': 'true' }, [
        h('path', {
          key: 'outer',
          d: 'M0.5 40V9a8.5 8.5 0 0 1 8.5-8.5H40',
          stroke: 'currentColor',
          'stroke-width': '1',
        }),
        h('path', {
          key: 'inner',
          d: 'M6 40V12a6 6 0 0 1 6-6H40',
          stroke: 'currentColor',
          'stroke-width': '0.5',
          opacity: '0.6',
        }),
        h('path', { key: 'pin', d: 'M9 5.6l3.4 3.4L9 12.4 5.6 9z', fill: 'currentColor', opacity: '0.9' }),
      ]);
    }

    /** 落款印章 + 四角金线 + 侧栏立绘。纯装饰：`pointer-events:none`，窄窗自动收起。 */
    const FAN_LINES = {
      day: '欢迎来到火花的直播间！',
      night: '今晚的烟花，只为你绽放。',
    };
    const FAN_MODES = [['auto', '随时间'], ['day', '火花'], ['night', '花火']];
    const FAN_BACKGROUNDS = { day: '白天.jpg', night: '黑夜.jpg' };

    function fanPhase(mode = store.value.themeMode) {
      if (mode === 'day' || mode === 'night') return mode;
      const hour = new Date().getHours();
      return hour >= 6 && hour < 19 ? 'day' : 'night';
    }

    function fanHeadline(value) {
      return value.hero?.[fanHeadlineKey(value)] || FAN_LINES[fanPhase(value.themeMode)];
    }

    function fanBackground(value) {
      const backgrounds = value.backgrounds ?? [];
      const selected = backgrounds.find((item) => item.name === value.background.current);
      const presetName = FAN_BACKGROUNDS[fanPhase(value.themeMode)];
      return selected ?? backgrounds.find((item) => item.origin === 'package' && item.name === presetName);
    }

    function fanHeadlineKey(value) {
      return fanPhase(value.themeMode) === 'night' ? 'nightHeadline' : 'headline';
    }

    function watchFanPhase() {
      let timer;
      function sync() {
        clearTimeout(timer);
        const state = store.value;
        if (state.enabled !== false && document.body.getAttribute(BODY_ATTR) !== fanPhase(state.themeMode)) {
          applyToDom(state);
          store.set({});
        }
        if (!document.hidden) timer = setTimeout(sync, 60000 - Date.now() % 60000 + 25);
      }
      document.addEventListener('visibilitychange', sync);
      window.addEventListener('focus', sync);
      sync();
      return () => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', sync);
        window.removeEventListener('focus', sync);
      };
    }

    function FanModeRow({ mode, ready, commit }) {
      return h('div', { className: 'spk-card rx-modes' }, [
        h('div', { key: 'label', className: 'spk-label' }, '昼夜切换'),
        h('div', { key: 'choices', className: 'rx-mode-control', role: 'group', 'aria-label': '昼夜切换' },
          FAN_MODES.map(([key, label]) => h('button', {
            key, type: 'button', className: 'spk-btn',
            disabled: !ready,
            'aria-pressed': mode === key,
            onClick: () => commit({ themeMode: key }),
          }, label))),
        h('small', { key: 'schedule', className: 'spk-hint' }, '本地时间 06:00 入昼 · 19:00 入夜'),
      ]);
    }

    function BrandMark({ size } = {}) {
      return h(Fox, { variant: 'brand', size });
    }

    function HeroCrown() {
      return h(Fox, { variant: 'hero' });
    }

    function FanOrnament() {
      const view = useStoreValue();
      if(!view.ready||!view.enabled)return null;
      const night = fanPhase(view.themeMode) === 'night';
      return h('div', { className: 'spk-ornament', 'aria-hidden': 'true' }, [
        h('div', { key: 'side', className: 'spk-side-figure' }),
        h('div', { key: 'shade', className: 'spk-side-shade' }),
        h('div', { key: 'frame', className: 'spk-frame' }, [0, 1, 2, 3].map(frameCorner)),
        h('div', { key: 'seal', className: 'spk-seal rx-calligraphy' }, [
          h(Fox, { key: 'mark', variant: 'seal' }),
          h('span', { key: 'zh', className: 'rx-calligraphy-zh' }, night ? '花火' : '火花'),
          view.decoration.sealLatin
            ? h('span', { key: 'en', className: 'rx-calligraphy-en' }, night ? 'SPARKLE' : 'SPARXIE')
            : null,
        ]),
      ]);
    }

    function Toggle({ checked, label, onChange }) {
      return h('button', {
        type: 'button',
        className: 'spk-switch',
        role: 'switch',
        'aria-checked': checked ? 'true' : 'false',
        'aria-label': label,
        onClick: () => onChange(!checked),
      });
    }

    function Row({ title, hint, control }) {
      return h('div', { className: 'spk-row' }, [
        h('div', { key: 'text', className: 'spk-col' }, [
          h('span', { key: 't', className: 'spk-label' }, title),
          hint ? h('span', { key: 'h', className: 'spk-hint' }, hint) : null,
        ]),
        control,
      ]);
    }

    const percent = (fraction) => Math.round(fraction * 100) + '%';

    function Slider({ value, min, max, step, label, hint, unit = '%', format, onInput, onCommit }) {
      const current = format ? format(value) : value + unit;
      return h('label', { className: 'spk-range' }, [
        h('span', { key: 'head', className: 'spk-range-head' }, [
          h('span', { key: 'name', className: 'spk-label' }, label),
          h('span', { key: 'value', className: 'spk-value' }, current),
        ]),
        h('span', { key: 'hint', className: 'spk-hint' }, hint),
        h('input', {
          key: 'input',
          className: 'spk-slider',
          type: 'range',
          min,
          max,
          step,
          value,
          'aria-label': label,
          'aria-description': hint,
          'aria-valuetext': current,
          onChange: (event) => onInput(Number(event.target.value)),
          onMouseUp: (event) => onCommit(Number(event.target.value)),
          onKeyUp: (event) => onCommit(Number(event.target.value)),
          onTouchEnd: (event) => onCommit(Number(event.target.value)),
        }),
      ]);
    }

    function SettingsSection() {
      const [value, setValue] = React.useState(store.value);
      React.useEffect(() => store.subscribe(() => setValue({ ...store.value })), []);

      const commit = (patch) => void save(patch);
      const local = (patch) => {
        store.set({ ...store.value, ...patch });
        applyToDom(store.value);
        setValue({ ...store.value });
      };

      const backgrounds = (value.backgrounds ?? []).filter(
        // 固定部件（开屏、落款、侧栏立绘）不列为可选背景。Host 侧也过滤了一次，
        // 这里再挡一次：改完 Host 不重启也能立刻从列表里消失。
        (item) => !/^(opening|signature-|sidebar-)/.test(item.name),
      );
      const decoration = value.decoration;
      // 旧 Host（重启前）不会回传构图字段：全部给兜底，否则设置页会整页崩
      const compose = {
        fit: value.background?.fit === 'contain' ? 'contain' : 'cover',
        focus: value.background?.focus ?? { x: 50, y: 50 },
        zoom: value.background?.zoom ?? 1,
        substrate: value.background?.substrate ?? 0.5,
      };
      const activeBackground = fanBackground(value);
      const saveStatus = value.save?.text
        ? h('span', { key: 'status', className: 'spk-status', 'data-state': value.save.state, role: 'status' }, value.save.text)
        : null;

      const cards = [
        h('div', { key: 'enabled', className: 'spk-card' }, [
          h(Row, {
            key: 'row',
            title: '启用假面放送室主题',
            hint: '关掉即恢复宿主原样：色板、背景、粒子、徽记一起撤掉。',
            control: h(Toggle, {
              checked: value.enabled,
              label: '启用假面放送室主题',
              onChange: (next) => commit({ enabled: next }),
            }),
          }),
        ]),
        h('div', { key: 'bg', className: 'spk-card' }, [
          h('span', { key: 'title', className: 'spk-card-title' }, '背景图'),
          backgrounds.length === 0
            ? h('span', { key: 'empty', className: 'spk-hint' }, '没有可用背景：上传一张，或把图片放进插件目录的 Background/ 后重载。')
            : h(
                'div',
                { key: 'grid', className: 'spk-grid' },
                backgrounds.map((item) =>
                  h(
                    'div',
                    { key: item.name, className: 'spk-thumb', 'data-selected': item.name === activeBackground?.name ? '1' : '0' },
                    [
                      h(
                        'button',
                        {
                          key: 'pick',
                          type: 'button',
                          className: 'spk-thumb-pick',
                          'aria-label': `使用背景 ${item.name}`,
                          onClick: () => commit({ background: { current: item.name } }),
                        },
                        h('img', { src: item.url, alt: item.name, loading: 'lazy' }),
                      ),
                      h('span', { key: 'name', className: 'spk-thumb-name' }, item.name),
                      item.origin === 'custom'
                        ? h(
                            'button',
                            {
                              key: 'del',
                              type: 'button',
                              className: 'spk-thumb-del',
                              'aria-label': `删除 ${item.name}`,
                              onClick: () => void removeBackground(item.name),
                            },
                            '×',
                          )
                        : null,
                    ],
                  ),
                ),
              ),
          h('div', { key: 'upload', className: 'spk-actions' }, [
            h('button', { key: 'preset', type: 'button', className: 'spk-btn',
              'aria-pressed': value.background.current === '',
              disabled: !value.ready,
              onClick: () => commit({ background: { current: '' } }),
            }, '使用昼夜预设'),
            h('label', { key: 'label', className: 'spk-btn' }, [
              '上传背景图',
              h('input', {
                key: 'input',
                type: 'file',
                accept: 'image/webp,image/png,image/jpeg,image/avif,image/gif',
                style: { display: 'none' },
                onChange: (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void uploadBackground(file);
                },
              }),
            ]),
            h('span', { key: 'hint', className: 'spk-hint' }, '单张 ≤ 12 MB；大图会自动缩到 2560 宽并转 WebP。上传的图存在 Background-custom/，只有这些能在这里删掉。'),
            value.upload.text === ''
              ? null
              : h(
                  'span',
                  { key: 'status', className: 'spk-status', 'data-state': value.upload.state },
                  value.upload.text,
                ),
          ]),
          h('div', { key: 'dim', className: 'spk-card-title' }, '背景色纱'),
          h(Slider, {
            key: 'dim-light',
            value: value.background.dim.light,
            min: 0,
            max: 0.85,
            step: 0.01,
            label: '白昼色纱浓度',
            hint: '只在浅色模式生效。往右加厚浅色薄纱，背景会更淡。',
            format: percent,
            onInput: (next) =>
              local({ background: { ...store.value.background, dim: { ...store.value.background.dim, light: next } } }),
            onCommit: (next) => saveSoon({ background: { dim: { light: next } } }),
          }),
          h(Slider, {
            key: 'dim-dark',
            value: value.background.dim.dark,
            min: 0,
            max: 0.85,
            step: 0.01,
            label: '长夜色纱浓度',
            hint: '只在深色模式生效。往右加厚深色薄纱，背景会更暗。',
            format: percent,
            onInput: (next) =>
              local({ background: { ...store.value.background, dim: { ...store.value.background.dim, dark: next } } }),
            onCommit: (next) => saveSoon({ background: { dim: { dark: next } } }),
          }),
          h('div', { key: 'compose-title', className: 'spk-card-title' }, '构图'),
          h(Row, {
            key: 'fit',
            title: '铺满 / 完整',
            hint: '铺满不留边但会裁切；完整能看全人物，空出来的地方用底色填。',
            control: h(
              'span',
              { className: 'spk-actions' },
              h(
                'button',
                {
                  key: 'fit',
                  type: 'button',
                  className: 'spk-btn',
                  onClick: () =>
                    commit({ background: { fit: compose.fit === 'contain' ? 'cover' : 'contain' } }),
                  'aria-label': '切换背景适配方式',
                },
                compose.fit === 'contain' ? '完整' : '铺满',
              ),
            ),
          }),
          h(Slider, {
            key: 'zoom',
            value: Math.round(compose.zoom * 100),
            min: 100,
            max: 180,
            step: 5,
            label: '背景缩放',
            hint: '100% 为当前构图的原大小。往右放大，画面边缘可能被裁掉。',
            onInput: (percent) =>
              local({ background: { ...store.value.background, zoom: percent / 100 } }),
            onCommit: (percent) => saveSoon({ background: { zoom: percent / 100 } }),
          }),
          h(Slider, {
            key: 'focus-x',
            value: compose.focus.x,
            min: 0,
            max: 100,
            step: 1,
            label: '水平焦点',
            hint: '50% 居中。往左选画面左侧，往右选画面右侧。',
            onInput: (next) =>
              local({ background: { ...store.value.background, focus: { ...compose.focus, x: next } } }),
            onCommit: (next) => saveSoon({ background: { focus: { x: next } } }),
          }),
          h(Slider, {
            key: 'focus-y',
            value: compose.focus.y,
            min: 0,
            max: 100,
            step: 1,
            label: '垂直焦点',
            hint: '50% 居中。往左选画面上方，往右选画面下方。',
            onInput: (next) =>
              local({ background: { ...store.value.background, focus: { ...compose.focus, y: next } } }),
            onCommit: (next) => saveSoon({ background: { focus: { y: next } } }),
          }),
          h(Slider, {
            key: 'substrate',
            value: Math.round(compose.substrate * 100),
            min: 0,
            max: 100,
            step: 5,
            label: '阅读衬底强度',
            hint: '往右让正文一侧的背景更淡或更暗，方便读字。效果随当前色纱浓度变化。',
            onInput: (percent) =>
              local({ background: { ...store.value.background, substrate: percent / 100 } }),
            onCommit: (percent) => saveSoon({ background: { substrate: percent / 100 } }),
          }),
        ]),
        h('div', { key: 'deco', className: 'spk-card' }, [
          h('span', { key: 'title', className: 'spk-card-title' }, '装饰'),
          h(Row, {
            key: 'petals',
            title: '飘落粒子',
            hint: '在背景层里飘，不会盖住正文。',
            control: h(Toggle, {
              checked: decoration.petals,
              label: '飘落粒子',
              onChange: (next) => commit({ decoration: { petals: next } }),
            }),
          }),
          h(Slider, {
            key: 'count',
            value: decoration.petalCount,
            min: 0,
            max: 14,
            step: 1,
            label: '粒子数量',
            hint: '开启飘落粒子后生效。往右增加，0 片时停止飘落。',
            unit: ' 片',
            onInput: (petalCount) => local({ decoration: { ...store.value.decoration, petalCount } }),
            onCommit: (petalCount) => saveSoon({ decoration: { petalCount } }),
          }),
          h(Row, {
            key: 'crown',
            title: '侧栏狐面徽记',
            hint: '在侧栏显示主题徽记。',
            control: h(Toggle, {
              checked: decoration.crownMark,
              label: '侧栏狐面徽记',
              onChange: (next) => commit({ decoration: { crownMark: next } }),
            }),
          }),
          h(Row, {
            key: 'hero',
            title: '欢迎页狐面徽记',
            hint: '空白会话标题上方的徽记。',
            control: h(Toggle, {
              checked: decoration.heroCrown,
              label: '欢迎页狐面徽记',
              onChange: (next) => commit({ decoration: { heroCrown: next } }),
            }),
          }),
          h(Row, {
            key: 'seal',
            title: '右下角落款',
            hint: '白天显示火花，夜晚显示花火。窄于 900px 时收起。',
            control: h(Toggle, {
              checked: decoration.seal,
              label: '右下角落款',
              onChange: (next) => commit({ decoration: { seal: next } }),
            }),
          }),
          h(Row, {
            key: 'sealLatin',
            title: '英文签名',
            hint: '在中文签名下显示角色的英文落款。',
            control: h(Toggle, {
              checked: decoration.sealLatin,
              label: '英文签名',
              onChange: (next) => commit({ decoration: { sealLatin: next } }),
            }),
          }),
          h(Row, {
            key: 'figure',
            title: '侧栏立绘',
            hint: '在侧栏那片空白里立一张图（底部对齐）；收成窄条时自动隐藏。下面可以挑图或上传自己的。',
            control: h(Toggle, {
              checked: decoration.figure,
              label: '侧栏立绘',
              onChange: (next) => commit({ decoration: { figure: next } }),
            }),
          }),
          h(Slider, {
            key: 'figure-scale',
            value: Math.round((decoration.figureScale ?? 1) * 100),
            min: 60,
            max: 130,
            step: 5,
            label: '立绘大小',
            hint: '100% 为默认大小。往右放大侧栏立绘。',
            onInput: (percent) => local({ decoration: { ...store.value.decoration, figureScale: percent / 100 } }),
            onCommit: (percent) => saveSoon({ decoration: { figureScale: percent / 100 } }),
          }),
          h(Slider, {
            key: 'figure-opacity',
            value: Math.round((decoration.figureOpacity ?? 0.62) * 100),
            min: 30,
            max: 100,
            step: 2,
            label: '立绘不透明度',
            hint: '往左更透，往右更清楚。100% 时立绘最实。',
            onInput: (percent) => local({ decoration: { ...store.value.decoration, figureOpacity: percent / 100 } }),
            onCommit: (percent) => saveSoon({ decoration: { figureOpacity: percent / 100 } }),
          }),
          h(Slider, {
            key: 'figure-inset',
            value: decoration.figureInset ?? 0,
            min: 0,
            max: 120,
            step: 4,
            label: '立绘离底距离',
            hint: '从侧栏底部按钮上方开始计算，往右将立绘向上抬。',
            unit: ' px',
            onInput: (pixels) => local({ decoration: { ...store.value.decoration, figureInset: pixels } }),
            onCommit: (pixels) => saveSoon({ decoration: { figureInset: pixels } }),
          }),
          h('div', { key: 'figure-grid', className: 'spk-grid spk-grid--figure' },
            (value.sidebarFigure?.options ?? []).map((item) =>
              h(
                'div',
                {
                  key: item.name,
                  className: 'spk-thumb',
                  'data-selected': (item.origin === 'package' ? '' : item.name) === (value.sidebarFigure?.current ?? '') ? '1' : '0',
                },
                [
                  h(
                    'button',
                    {
                      key: 'pick',
                      type: 'button',
                      className: 'spk-thumb-pick',
                      'aria-label': `使用立绘 ${item.name}`,
                      // 随包那张用空字符串表示
                      onClick: () => commit({ figure: { current: item.origin === 'package' ? '' : item.name } }),
                    },
                    h('img', { src: item.url, alt: item.name, loading: 'lazy' }),
                  ),
                  h('span', { key: 'name', className: 'spk-thumb-name' }, item.origin === 'package' ? '随包立绘' : item.name),
                  item.origin === 'custom'
                    ? h(
                        'button',
                        {
                          key: 'del',
                          type: 'button',
                          className: 'spk-thumb-del',
                          'aria-label': `删除立绘 ${item.name}`,
                          onClick: () => void removeFigure(item.name),
                        },
                        '×',
                      )
                    : null,
                ],
              ),
            ),
          ),
          h('div', { key: 'figure-actions', className: 'spk-actions' }, [
            h('button',{key:'auto',type:'button',className:'spk-btn','aria-pressed':!value.figure?.current,onClick:()=>commit({figure:{current:''}})},'恢复昼夜立绘'),
            h('label', { key: 'pick', className: 'spk-btn' }, [
              '上传立绘',
              h('input', {
                key: 'input',
                type: 'file',
                accept: 'image/png,image/jpeg,image/webp,image/avif,image/gif',
                className: 'spk-file-hidden',
                onChange: (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file !== undefined) void uploadFigure(file);
                },
              }),
            ]),
            figureStatus.state === 'idle'
              ? null
              : h('span', {
                  key: 'note',
                  className: 'spk-status',
                  'data-state': figureStatus.state,
                  role: 'status',
                }, figureStatus.text),
          ]),
          h(Row, {
            key: 'frame',
            title: '四角金线',
            hint: '像装裱的画框，让界面读起来是一幅画。',
            control: h(Toggle, {
              checked: decoration.frame,
              label: '四角金线',
              onChange: (next) => commit({ decoration: { frame: next } }),
            }),
          }),
        ]),
        h('div', { key: 'look', className: 'spk-card' }, [
          h('span', { key: 'title', className: 'spk-card-title' }, '外观'),
          h(Row, {
            key: 'glass',
            title: '玻璃强度',
            hint: '清淡更透、厚重更稳。只影响面板背景，不影响正文清晰度。',
            control: h(
              'span',
              { className: 'spk-actions' },
              ['清淡', '标准', '厚重'].map((text, index) =>
                h(
                  'button',
                  {
                    key: text,
                    type: 'button',
                    className: 'spk-btn',
                    'data-on': (decoration.glass ?? 1) === index ? '1' : '0',
                    'aria-pressed': (decoration.glass ?? 1) === index,
                    onClick: () => commit({ decoration: { glass: index } }),
                  },
                  text,
                ),
              ),
            ),
          }),
          h(Slider, {
            key: 'clarity',
            value: Math.round(value.decoration.clarity ?? 55),
            min: 0,
            max: 100,
            step: 5,
            label: '面板通透度',
            hint: '往右让侧栏和其他大面积面板更透明。整张背景的明暗由色纱控制。',
            onInput: (next) => local({ decoration: { ...store.value.decoration, clarity: next } }),
            onCommit: (next) => saveSoon({ decoration: { clarity: next } }),
          }),
          h('div', { key: 'presets', className: 'spk-actions' }, [
            h(
              'button',
              {
                key: 'raw',
                type: 'button',
                className: 'spk-btn',
                onClick: () =>
                  commit({
                    background: { dim: { light: 0, dark: 0 }, substrate: 0 },
                    decoration: { glass: 0, clarity: 100 },
                  }),
              },
              '原画',
            ),
            h(
              'button',
              {
                key: 'balance',
                type: 'button',
                className: 'spk-btn',
                onClick: () =>
                  commit({
                    background: { dim: { light: 0.12, dark: 0.18 }, substrate: 0.25 },
                    decoration: { glass: 1, clarity: 55 },
                  }),
              },
              '平衡',
            ),
            h(
              'button',
              {
                key: 'deep',
                type: 'button',
                className: 'spk-btn',
                onClick: () =>
                  commit({
                    background: { dim: { light: 0.3, dark: 0.34 }, substrate: 0.55 },
                    decoration: { glass: 2, clarity: 25 },
                  }),
              },
              '沉浸',
            ),
            h('span', { key: 'hint', className: 'spk-hint' }, '三个预设会同时调色纱、衬底、玻璃与通透度。'),
          ]),
          h('div', { key: 'probe', className: 'spk-actions' }, [
            h(
              'button',
              {
                key: 'btn',
                type: 'button',
                className: 'spk-btn',
                onClick: () => {
                  const rows = syncOverlayClear();
                  store.set({
                    ...store.value,
                    probe: describeProbe(rows).length === 0
                      ? ['没有找到会话主列（可能还在加载），先刷新一次再点。']
                      : describeProbe(rows),
                  });
                  setValue({ ...store.value });
                },
              },
              '检查遮挡层',
            ),
            h('span', { key: 'hint', className: 'spk-hint' },
              '插件会自动把主列祖先链上的不透明底色与 backdrop-filter 清掉；点这里可以看到清掉了什么。'),
          ]),
          (value.probe ?? []).length === 0
            ? null
            : h(
                'div',
                { key: 'probe-list', className: 'spk-probe' },
                (value.probe ?? []).map((line, index) =>
                  h('code', { key: String(index), className: 'spk-probe-line' }, line),
                ),
              ),
        ]),
        h('div', { key: 'hero', className: 'spk-card' }, [
          h('span', { key: 'title', className: 'spk-card-title' }, '欢迎页'),
          h(Row, {
            key: 'replace',
            title: '自定义欢迎语',
            hint: '只修改当前时段。通过昼夜切换编辑另一句。',
            control: h(Toggle, {
              checked: value.hero.replace,
              label: '替换欢迎页文案',
              onChange: (next) => commit({ hero: { replace: next } }),
            }),
          }),
          h('input', {
            key: 'headline',
            className: 'spk-input',
            type: 'text',
            maxLength: 40,
            value: value.hero[fanHeadlineKey(value)] ?? FAN_LINES[fanPhase(value.themeMode)],
            'aria-label': '欢迎页文案',
            placeholder: FAN_LINES[fanPhase(value.themeMode)],
            onChange: (event) => {
              const headline = event.target.value;
              store.set({ ...store.value, hero: { ...store.value.hero, [fanHeadlineKey(value)]: headline } });
              applyToDom(store.value);
              setValue({ ...store.value });
            },
            onBlur: (event) => commit({ hero: { [fanHeadlineKey(value)]: event.target.value } }),
            onKeyDown: (event) => {
              if (event.key === 'Enter') event.target.blur();
            },
          }),
          h('div', { key: 'reset-headline', className: 'spk-actions' }, [
            h(
              'button',
              {
                key: 'btn',
                type: 'button',
                className: 'spk-btn',
                onClick: () => {
                  // 文案曾经被按 GBK 读过一次，存进了乱码：给一个一键还原
                  store.set({ ...store.value, hero: { ...store.value.hero, [fanHeadlineKey(value)]: FAN_LINES[fanPhase(value.themeMode)] } });
                  applyToDom(store.value);
                  setValue({ ...store.value });
                  commit({ hero: { [fanHeadlineKey(value)]: FAN_LINES[fanPhase(value.themeMode)] } });
                },
              },
              '重置文案',
            ),
            h('span', { key: 'hint', className: 'spk-hint' }, `默认：${FAN_LINES[fanPhase(value.themeMode)]}`),
          ]),
        ]),
        h('div', { key: 'opening', className: 'spk-card' }, [
          h('span', { key: 'title', className: 'spk-card-title' }, '开屏动画'),
          value.opening.hasOpening
            ? h(Row, {
                key: 'enabled',
                title: '启动时播放',
                hint: '点击画面或按 Esc / 空格 / 回车都能立刻跳过；系统开了「减少动态效果」时整段不播。',
                control: h(Toggle, {
                  checked: value.opening.enabled,
                  label: '启动时播放开屏动画',
                  onChange: (next) => commit({ opening: { enabled: next } }),
                }),
              })
            : h(
                'span',
                { key: 'missing', className: 'spk-hint' },
                '没有找到开屏视频：把 opening.mp4 放进插件目录的 Background/（可选配 opening-poster.webp 作首帧）。',
              ),
          h(Row, {
            key: 'sound',
            title: '开屏音乐',
            hint: '默认有声。关闭后，启动和重播开屏时均静音。',
            control: h(Toggle, {
              checked: value.opening.sound,
              label: '开屏音乐',
              onChange: (next) => commit({ opening: { sound: next } }),
            }),
          }),
          h(Row, {
            key: 'once',
            title: '每个会话只播一次',
            hint: '关掉则每次刷新页面都播。',
            control: h(Toggle, {
              checked: value.opening.oncePerSession,
              label: '每个会话只播一次',
              onChange: (next) => commit({ opening: { oncePerSession: next } }),
            }),
          }),
          h('div', { key: 'actions', className: 'spk-actions' }, [
            h(
              'button',
              {
                key: 'replay',
                type: 'button',
                className: 'spk-btn',
                disabled: !value.enabled || !value.opening.hasOpening,
                onClick: () => playOpening(store.value.opening, true),
              },
              '再看一次',
            ),
          ]),
        ]),
        h('div', { key: 'foot', className: 'spk-card' }, [
          h('div', { key: 'actions', className: 'spk-actions' }, [
            h('button', { key: 'export', type: 'button', className: 'spk-btn', disabled: !value.ready || value.save?.state === 'busy', onClick: downloadSettings }, '导出配置'),
            h('label', { key: 'import', className: 'spk-btn spk-file-action' }, [
              '导入配置',
              h('input', { key: 'file', type: 'file', accept: '.json,application/json', 'aria-label': '导入主题配置',
                disabled: !value.ready || value.save?.state === 'busy',
                onChange: (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void importSettings(file);
                } }),
            ]),
            h(
              'button',
              {
                key: 'reset',
                type: 'button',
                className: 'spk-btn',
                onClick: () =>
                  commit({
                    background: {
                      current: '',
                      dim: { light: 0.12, dark: 0.18 },
                      fit: 'cover',
                      focus: { x: 50, y: 50 },
                      zoom: 1,
                      substrate: 0.25,
                    },
                    decoration: {
                      petals: true,
                      broadcast: true, reader: true, badge: true, status: true, motion: true, intensity: 2, clicks: true, economy: false,
                      petalCount: 8,
                      crownMark: true,
                      heroCrown: true,
                      seal: true,
                      sealLatin: true,
                      frame: true,
                      figure: true,
                      figureScale: 1,
                      glass: 1,
                      clarity: 55,
                      figureOpacity: 0.62,
                      figureInset: 0,
                    },
                    figure: { current: '' },
                    themeMode: 'auto',
                    opening: { enabled: true, oncePerSession: false, sound: true },
                    hero: { replace: true, headline: DEFAULT_HEADLINE, nightHeadline: '今晚的烟花，只为你绽放。' },
                  }),
              },
              '恢复默认',
            ),
          ]),
          h('span', { key: 'notice', className: 'spk-hint' }, '配置记录选项和文件名，背景与立绘文件需单独备份。'),
        ]),
      ];
      cards.splice(2, 0, ...studioCards(decoration, commit, local));
      const sections = ['背景与构图', '直播间', '动效与性能', '装饰与立绘', '玻璃与阅读', '欢迎页', '开屏动画', '配置与恢复'];
      return h('div', { className: 'spk-page' }, [
        h('div', { key: 'preview', className: 'spk-preview' }, [
          activeBackground ? h('div', { key: 'art', className: 'spk-preview-art', 'aria-hidden': 'true', style: {
            backgroundImage: `url("${activeBackground.url}")`,
            backgroundSize: compose.fit,
            backgroundPosition: `${compose.focus.x}% ${compose.focus.y}%`,
            transform: `scale(${compose.zoom})`,
            transformOrigin: `${compose.focus.x}% ${compose.focus.y}%`,
          } }) : null,
          h('div', { key: 'copy', className: 'spk-preview-copy' }, [
            h('h2', { key: 'title', className: 'spk-preview-title' }, '假面放送室'),
            h('div', { key: 'detail', className: 'spk-preview-detail' }, activeBackground?.name || (fanPhase(value.themeMode) === 'day' ? '火花 · 霓虹放送' : '花火 · 烟火夜话')),
          ]),
        ]),
        cards[0],
        h(FanModeRow, { key: 'mode', mode: value.themeMode, ready: value.ready, commit }),
        h('div', { key: 'views', className: 'spk-presets', role: 'group', 'aria-label': '一键场景' }, VIEW_PRESETS.map((preset) => {
          const active = Object.entries(preset.decoration).every(([key, setting]) => decoration[key] === setting) &&
            ['light', 'dark'].every((key) => value.background.dim[key] === preset.background.dim[key]) &&
            compose.substrate === preset.background.substrate;
          return h('button', {
            key: preset.id, type: 'button', className: 'spk-btn', 'data-on': active ? '1' : '0', 'aria-pressed': active,
            disabled: !value.ready || value.save?.state === 'busy',
            onClick: () => commit({ background: preset.background, decoration: preset.decoration }),
          }, [
            h('span', { key: 'label', className: 'spk-preset-label' }, preset.name),
            h('span', { key: 'hint', className: 'spk-hint' }, preset.hint),
          ]);
        })),
        saveStatus,
        ...cards.slice(1).map((card, index) => h('details', { key: sections[index], className: 'spk-section' }, [
          h('summary', { key: 'summary' }, sections[index]), card,
        ])),
      ]);
    }

    // ------------------------------------------------------------------- body
    // `single` 槽位在同优先级已有占用者时会抛错；抛出去会被算到声明该槽的宿主入口头上，
    // 在 Desktop 上等于整个客户端入口激活失败（cyrene 的 issue #1）。所以每处都自己兜住。
    function safe(slot, register) {
      try {
        return register();
      } catch (error) {
        console.warn(`[sparxie] ${slot} not registered: ${error instanceof Error ? error.message : error}`);
        return undefined;
      }
    }

    function apply(ctx) {
      // 1) 作用域样式表：插件停用即整层移除
      ctx.effect(() => {
        const tag = document.createElement('style');
        tag.dataset.sparxie = '';
        tag.textContent = CSS;
        document.head.appendChild(tag);
        return () => tag.remove();
      }, 'sparxie: stylesheet');

      // 2) body 作用域 + 背景层，卸载时全部还原
      ctx.effect(() => {
        const body = document.body;
        if (!body) return () => {};
        const { el } = ensureLayer();
        // 是否挂上 body 作用域由 applyToDom 按 enabled 决定
        applyToDom(store.value);
        const stopStudio = studioLifecycle(el);
        return () => {
          stopStudio();
          for (const name of [BODY_ATTR, SKIN_ATTR, BG_ATTR, 'data-spk-crown', 'data-spk-hero', 'data-spk-seal', 'data-spk-frame', 'data-spk-headline', 'data-spk-figure', 'data-spk-side', 'data-spk-fit', 'data-spk-glass', 'data-spk-figure-edge', 'data-spk-paused']) {
            body.removeAttribute(name);
          }
          for (const name of ['--spk-dim-light', '--spk-dim-dark', '--spk-headline', '--spk-figure-url', '--spk-figure-scale', '--spk-focus-x', '--spk-focus-y', '--spk-bg-zoom', '--spk-read-strength', '--spk-figure-o', '--spk-figure-inset', '--spk-alpha-scale', '--spk-halo']) {
            body.style.removeProperty(name);
          }
          if (layer !== null) {
            layer.el.remove();
            layer = null;
          }
        };
      }, 'sparxie: scope + background layer');

      // 3) 设定：一次拉取
      void load();

      // 5) 槽位
      ctx.slots.inject('settings.section', () =>
        safe('settings.section', () =>
          ctx.slots.register(
            { name: 'settings.section', id: 'sparxie', order: 41, label: () => '假面放送室' },
            SettingsSection,
          ),
        ),
      );

      ctx.slots.inject('shell.overlay', () =>
        safe('shell.overlay', () =>
          ctx.slots.register({ name: 'shell.overlay', id: 'sparxie-ornament', order: -90 }, FanOrnament),
        ),
      );

      // 用独立的优先级覆盖宿主徽记，同时兼容还在使用旧优先级的主题。
      // 读取已保存的总开关后再占位，避免未启用的主题在启动时抢占同优先级的槽位。
      // 关掉主题后注销，让宿主恢复自己的徽记。
      ctx.effect(() => {
        let disposers = [];
        let lastEnabled = null;
        const release = () => {
          for (const dispose of disposers) {
            try {
              dispose();
            } catch (error) {
              console.warn('[sparxie] mark dispose failed', error);
            }
          }
          disposers = [];
        };
        const sync = () => {
          const enabled = store.value.ready && store.value.enabled !== false;
          const flags = [enabled,store.value.decoration.crownMark,store.value.decoration.heroCrown].join(':');
          if (flags === lastEnabled) return;
          lastEnabled = flags;
          release();
          if (!enabled) return;
          if(store.value.decoration.crownMark) disposers.push(
            ctx.slots.inject('sidebar.brand.mark', () =>
              safe('sidebar.brand.mark', () =>
                ctx.slots.register({ name: 'sidebar.brand.mark', priority: MARK_PRIORITY }, BrandMark),
              ),
            ),
          );
          if(store.value.decoration.heroCrown) disposers.push(
            ctx.slots.inject('conversation.hero.brand.mark', () =>
              safe('conversation.hero.brand.mark', () =>
                ctx.slots.register({ name: 'conversation.hero.brand.mark', priority: MARK_PRIORITY }, HeroCrown),
              ),
            ),
          );
        };
        const unsubscribe = store.subscribe(sync);
        sync();
        return () => {
          unsubscribe();
          release();
        };
      }, 'sparxie: marks follow enabled');
    }

    return { inject: ['slots'], apply };
  },
});
