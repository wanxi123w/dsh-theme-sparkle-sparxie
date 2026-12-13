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
/* studio:style */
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
    /* studio:logic */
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
