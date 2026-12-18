(()=>{(()=>{"use strict";const Pe=`@charset "UTF-8";
@keyframes scale-fade{0%{opacity:0;transform:scale(.8) rotateX(-40deg)}50%{opacity:1}70%{transform:scale(1.05) rotateX(0)}to{transform:scale(1) rotateX(0)}}
.msc-confirm--animate{transform-origin:bottom center;animation:scale-fade .3s forwards cubic-bezier(.8,.02,.45,.91)}
.msc-confirm{display:none;color:var(--text-color);-webkit-font-smoothing:antialiased;position:fixed;z-index:10020;top:0;left:0;width:100%;height:100%}
.msc-overlay{position:fixed;top:0;height:100%;width:100%;opacity:.9;left:0;background-color:var(--bg-main-color);z-index:10020}
.msc-confirm button{background:none;border:none;cursor:pointer;transition:all .2s ease-in}
.msc-confirm button:focus{outline:none}
.msc-close{position:absolute;top:0;right:0;width:40px;height:40px;border-radius:20px;font-size:1.2em;text-align:center;vertical-align:middle}
.msc-close:hover{background:var(--bg-main-color)}
.msc-content{position:relative;z-index:10021;background:var(--bg-main-color);opacity:1;max-width:480px;margin:10% auto;padding:40px;text-align:center}
@media(max-width:600px){.msc-content{padding:10px 0}}
.msc-title{font-size:2em;line-height:1.3;margin:0 0 .1em}
.msc-body{font-size:1.2em;margin-bottom:1em;color:666}
.msc-body p{margin:0 0 10px}
.msc-input{box-sizing:border-box;width:100%;height:38px;font-size:14px;text-align:center;letter-spacing:.02em;font-weight:400;font-style:normal;font-family:Lucida Grande,Lucida Sans Unicode,Lucida Sans,Geneva,Verdana,sans-serif;border:none;border-bottom:1px solid rgba(0,0,0,.15);padding:0 15px}
.msc-input:focus{outline:none;border-color:#0f985a}
.msc-action button{border:1px solid #ccc;padding:10px 20px;border-radius:25px;min-width:80px;background:var(--bg-main-color)}
.msc-action button:focus{outline:none}
.msc-ok{margin-right:10px}
button.msc-ok:hover,button.msc-ok:focus{border:1px solid #0F985A;color:#0f985a}
button.msc-cancel:hover,button.msc-cancel:focus{border:1px solid var(--text-color);color:var(--text-color)}
.msc-sub{white-space:pre-line}
:root{--dark-color: #333;--fade-color: #555;--gray-color: #888;--main-color: #2ea44f;--sub-color: #45ca6b;--text-color: #333;--link-color: #555;--link-hover-color: #333;--bg-main-color: #fff;--bg-sub-color: #fbfbfb;--glass-color: rgba(0, 0, 0, .05)}
a,abbr,acronym,address,applet,big,caption,cite,dd,del,dfn,div,dl,dt,em,fieldset,font,form,html,iframe,img,ins,kbd,label,legend,li,object,ol,q,s,samp,small,span,strike,sub,sup,table,tbody,td,tfoot,th,thead,tr,tt,ul,var{margin:0;padding:0;border:0;outline:0;vertical-align:baseline;font-size:inherit}
@font-face{font-family:EmojiSubset;src:local("Segoe UI Emoji"),url(../static/font/emoji-subset.woff2) format("woff2");unicode-range:U+1F30C,U+1F4AB,U+2728}
body{border:0;margin:0;color:var(--text-color);font-family:-apple-system,BlinkMacSystemFont,Helvetica Neue,PingFang SC,Microsoft YaHei,Source Han Sans SC,Noto Sans CJK SC,WenQuanYi Micro Hei,sans-serif;font-size:small;line-height:1.5em;background-color:#fff}
@media screen and (max-width:500px){body{-webkit-text-size-adjust:100%}}
.emoji{font-family:EmojiSubset,-apple-system,BlinkMacSystemFont,Helvetica Neue,PingFang SC,Microsoft YaHei,Source Han Sans SC,Noto Sans CJK SC,WenQuanYi Micro Hei,sans-serif}
a{text-decoration:none;color:var(--link-color)}
a:hover{color:var(--link-hover-color)}
ol,ul{list-style:none}
input,textarea{outline:none}
textarea{line-height:128%}
table{border-collapse:separate;border-spacing:0}
blockquote,h1,h2,h3,h5,h6,p{padding:0;border:0}
blockquote,p{font-family:inherit}
blockquote,body,code,h1,h2,h3,h4,h5,h6,p,pre{outline:0;font-style:inherit;vertical-align:baseline}
blockquote,code,p,pre{font-size:100%}
blockquote,code,p,pre{font-weight:inherit}
body,code{margin:0}
blockquote:after,blockquote:before,q:after,q:before{content:""}
blockquote,q{quotes:"" ""}
[disabled]{opacity:.5;pointer-events:none}
p{margin:5px 0}
select{font-family:arial;font-size:14px;color:#222;margin:0;padding:3px}
h1,h2,h3,h4,h5,h6{font-weight:700;margin:5px 0}
h2{font-size:120%}
h3,h4{font-size:110%}
h5{font-size:100%}
@media screen and (max-width:500px){html{width:100%}}
.bg1{background-color:#fffcf8}
@media screen and (max-width:500px){.bg1{background-color:#f8f8f8}}
@media only screen and (min-width:500px){.bg1{transition:background-color 1s;transition:background-image 1s;background-image:linear-gradient(#d4d4d4 1px,transparent 1px),linear-gradient(to right,#d4d4d4 1px,transparent 1px);background-size:32px 32px}.bg2{background-color:#fff;transition:background-color 1s;transition:background-image 1s;background:linear-gradient(135deg,rgba(207,207,207,.333) 25%,transparent 25%) -40px 0px / 80px 80px,linear-gradient(225deg,#cfcfcf 25%,transparent 25%) -40px 0px / 80px 80px,linear-gradient(315deg,rgba(207,207,207,.333) 25%,transparent 25%) 0px 0px / 80px 80px,linear-gradient(45deg,#cfcfcf 25%,#f5f5f5 25%) 0px 0px / 80px 80px}.bg3{background-color:#fff;background-image:linear-gradient(135deg,#d9d9d9 25%,transparent 25%),linear-gradient(225deg,#d9d9d9 25%,transparent 25%),linear-gradient(45deg,#d9d9d9 25%,transparent 25%),linear-gradient(315deg,#d9d9d9 25%,#fefefe 25%);background-size:80px 80px;background-position:80px 0px,80px 0px,0px 0px,0px 0px;background-repeat:repeat}}
.avatar-normal{height:40px;width:40px;border-radius:15%;box-shadow:0 0 3px #0000001a;display:inline-block;color:transparent}
.iconpark-icon{width:12px;height:12px;vertical-align:middle}
.nsk-badge{white-space:nowrap}
.nsk-badge.read-only{color:#c71e1e;font-size:12px;border:1px solid;padding:0 2px}
.small-margin{margin:5px 0}
.nsk-container{width:1080px;box-sizing:border-box;margin:auto}
@media screen and (max-width:1200px){.nsk-container{width:auto;margin:0 20px}}
@media screen and (max-width:500px){.nsk-container{margin:0}}
.btn{-webkit-appearance:none;-moz-appearance:none;appearance:none;background-color:#2ea44f;border:1px solid rgba(27,31,35,.15);box-shadow:#1b1f231a 0 1px;box-sizing:border-box;color:#fff;cursor:pointer;display:inline-block;font-family:-apple-system,system-ui,Segoe UI,Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji";font-weight:600;line-height:20px;padding:6px 16px;position:relative;text-align:center;text-decoration:none;-moz-user-select:none;user-select:none;-webkit-user-select:none;touch-action:manipulation;vertical-align:middle;white-space:nowrap;padding:0 1rem;font-size:14px;line-height:25px;height:27px;border-radius:4px}
.btn:hover{background-color:#45ca6b}
.category-description{color:#555;line-height:1.5;margin-bottom:30px}
.circle-icon{width:15px;height:15px;border-radius:50%;padding:1px}
.pined{color:#fff;background-color:#303030}
.award{color:#ef740a;position:relative;top:-1px}
.pined.payed{color:#774b00;background-color:#fddea9}
.loading-img{max-width:10px;max-height:10px}
.logo-link:active{-webkit-tap-highlight-color:rgba(0,0,0,0)}
[id$=mount]{text-align:center;line-height:80px}
.skeleton{animation:loading 2s ease infinite}
.avatar-normal.skeleton{animation-iteration-count:2}
@keyframes loading{0%{background:#aaa;background-size:300% 100%;background-image:linear-gradient(100deg,#eee 40%,#fff,#eee 60%);background-position:100% 50%}to{background:#aaa;background-size:300% 100%;background-image:linear-gradient(100deg,#eee 40%,#fff,#eee 60%);background-position:0 50%}}
@keyframes opacity{0%{opacity:1}50%{opacity:.3}to{opacity:1}}
.blocked-post,.blocked-comment{display:none!important}
.new-discussion{width:100%;margin-bottom:1rem}
a.new-discussion{color:#fff}
.grecaptcha-badge{visibility:hidden}
.msc-body,.msc-ok,.msc-cancel{color:var(--text-color)}
.triangle-right,.triangle-left{display:inline-block;width:0px;height:0px;border-style:solid;border-width:0 6px 10px;border-color:transparent transparent gray transparent}
.triangle-right{transform:rotate(90deg)}
.triangle-left{transform:rotate(270deg)}
.post-content{margin-top:14px;margin-bottom:16px;font-size:14px;line-height:1.5;overflow:hidden;color:#444}
.post-content i:not([class]){display:none}
.post-content img{margin:1rem 2.5%;max-width:95%;box-shadow:0 0 4px #0006}
.post-content img.sticker{box-shadow:none;max-width:90px;margin:0;vertical-align:middle}
.post-content img[src$=noshadow]{box-shadow:none}
.post-content video.sticker{vertical-align:middle}
.post-content p{margin:10px 0}
.post-content h2{line-height:1.5;color:#2ea44f}
.post-content h2,.post-content hr{border-bottom:1px solid #e9e9e9;border-top:none}
.post-content a{color:#0dbc79}
.post-content h3,.post-content h4,.post-content h5,.post-content h6{line-height:1.25;color:#555a62}
.post-content a,.post-content div,.post-content h1,.post-content h2,.post-content h3,.post-content h4,.post-content h5,.post-content h6,.post-content p,.post-content span,.post-content td,.post-content th{word-break:break-word;text-overflow:ellipsis}
.post-content h2{font-size:17px}
.post-content h3{font-size:16px}
.post-content blockquote{background:#0000000d;border-left:4px solid rgba(0,0,0,.1);margin:1em;padding:1ex 10px;min-width:200px;overflow-y:auto}
.post-content code,.post-content pre{border-radius:2px;background:#ffff9954;padding:4px 8px;font-family:monospace;overflow:auto;border:1px solid #eec}
.post-content pre>code{background-color:unset}
.post-content code{white-space:pre-wrap}
.post-content pre,.post-content pre code{white-space:pre}
.post-content pre{margin:1em 0;box-sizing:border-box;max-width:724px}
.post-content pre code{border:0;padding:0}
.post-content ol,.post-content ul{margin:1em 0 1em 2em}
.post-content ol li,.post-content ol ol ol ol li,.post-content ol ol ol ol ol ol ol li{list-style:decimal!important}
.post-content ol ol li,.post-content ol ol ol ol ol li{list-style:lower-alpha!important}
.post-content ol ol ol li,.post-content ol ol ol ol ol ol li{list-style:lower-roman!important}
.post-content ol ol,.post-content ol ul,.post-content ul ol,.post-content ul ul{margin:0 0 0 1em}
.post-content ul li{list-style:none!important;position:relative}
.post-content ul li:before{content:"\u2022";font-family:arial,serif!important;position:absolute;left:-1em}
.post-content li,.post-content.post-content ul li{margin:5px 0}
.post-content table{max-width:100%;border-collapse:unset;margin-bottom:18px;overflow:hidden;font-size:13px;background:#f2f6fc;border:1px solid #dcdcdc;border-radius:4px;border-spacing:0;box-sizing:border-box;outline:0;text-align:center}
.post-content table thead th{font-weight:500;background:#ebeef5}
.post-content table td,.post-content table th{padding:8px;border-right:1px solid #dcdcdc;border-bottom:1px solid #dcdcdc}
.post-content>div{padding:3px}
.post-content .img-loading,.post-content .img-error{min-width:80px;min-height:60px}
.post-content .img-error{background-image:url(/static/image/img-load-error.svg),linear-gradient(45deg,#ccc 25%,transparent 25%),linear-gradient(-45deg,#ccc 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ccc 75%),linear-gradient(-45deg,transparent 75%,#ccc 75%);background-size:contain,20px 20px,20px 20px,20px 20px,20px 20px;background-repeat:no-repeat,repeat,repeat,repeat,repeat;background-position:center,0 0,0 10px,10px -10px,-10px 0px}
.post-content a[href^="/member?t="]{color:#0f8055;font-style:italic}
.dark-layout .post-content a[href^="/member?t="]{color:#1c9165}
.dark-layout .post-content details{background:#3b3b3b}
.post-content details{background:#f9fafe;border-radius:16px;padding:1em 2em;margin:1em 0}
.post-content summary{cursor:pointer;padding:0;position:relative}
.dark-layout .post-content details[open]>summary{border-bottom:1px solid #2a2b2d}
.post-content details[open]>summary{border-bottom:1px solid #e3e8f4;padding:0 0 1em;margin:0 0 1em}
.post-content .card{border-radius:16px;padding:1em 2em;margin:1em 0}
.post-content .card.note{background-color:#d5f0c3}
.dark-layout .post-content .card.note{background-color:#d5f0c343}
.post-content .card.warning{background-color:#ffbab5}
.dark-layout .post-content .card.warning{background-color:#ffbab543}
.post-content .card.info{background-color:#c6e3ff}
.dark-layout .post-content .card.info{background-color:#c6e3ff43}
.post-content .card.draft{background-color:#ebbfeb}
.dark-layout .post-content .card.draft{background-color:#ebbfeb43}
td,th{vertical-align:middle}
.dark-layout pre code.hljs{display:block;overflow-x:auto;padding:1em}
.dark-layout code.hljs{padding:3px 5px}
.dark-layout .hljs{color:#abb2bf;background:#282c34}
.dark-layout .hljs-comment,.dark-layout .hljs-quote{color:#5c6370;font-style:italic}
.dark-layout .hljs-doctag,.dark-layout .hljs-keyword,.dark-layout .hljs-formula{color:#c678dd}
.dark-layout .hljs-section,.dark-layout .hljs-name,.dark-layout .hljs-selector-tag,.dark-layout .hljs-deletion,.dark-layout .hljs-subst{color:#e06c75}
.dark-layout .hljs-literal{color:#56b6c2}
.dark-layout .hljs-string,.dark-layout .hljs-regexp,.dark-layout .hljs-addition,.dark-layout .hljs-attribute,.dark-layout .hljs-meta .hljs-string{color:#98c379}
.dark-layout .hljs-attr,.dark-layout .hljs-variable,.dark-layout .hljs-template-variable,.dark-layout .hljs-type,.dark-layout .hljs-selector-class,.dark-layout .hljs-selector-attr,.dark-layout .hljs-selector-pseudo,.dark-layout .hljs-number{color:#d19a66}
.dark-layout .hljs-symbol,.dark-layout .hljs-bullet,.dark-layout .hljs-link,.dark-layout .hljs-meta,.dark-layout .hljs-selector-id,.dark-layout .hljs-title{color:#61aeee}
.dark-layout .hljs-built_in,.dark-layout .hljs-title.class_,.dark-layout .hljs-class .hljs-title{color:#e6c07b}
.dark-layout .hljs-emphasis{font-style:italic}
.dark-layout .hljs-strong{font-weight:700}
.dark-layout .hljs-link{text-decoration:underline}
pre code.hljs{display:block;overflow-x:auto;padding:1em}
code.hljs{padding:3px 5px}
.hljs{color:#383a42;background:#fafafa}
.hljs-comment,.hljs-quote{color:#a0a1a7;font-style:italic}
.hljs-doctag,.hljs-keyword,.hljs-formula{color:#a626a4}
.hljs-section,.hljs-name,.hljs-selector-tag,.hljs-deletion,.hljs-subst{color:#e45649}
.hljs-literal{color:#0184bb}
.hljs-string,.hljs-regexp,.hljs-addition,.hljs-attribute,.hljs-meta .hljs-string{color:#50a14f}
.hljs-attr,.hljs-variable,.hljs-template-variable,.hljs-type,.hljs-selector-class,.hljs-selector-attr,.hljs-selector-pseudo,.hljs-number{color:#986801}
.hljs-symbol,.hljs-bullet,.hljs-link,.hljs-meta,.hljs-selector-id,.hljs-title{color:#4078f2}
.hljs-built_in,.hljs-title.class_,.hljs-class .hljs-title{color:#c18401}
.hljs-emphasis{font-style:italic}
.hljs-strong{font-weight:700}
.hljs-link{text-decoration:underline}
pre>code{background-color:transparent!important}
pre:has(>code),pre.shiki{background-color:#f6f6f7!important;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;font-family:Consolas,Monaco,Andale Mono,Ubuntu Mono,monospace;font-size:1em;text-align:left;word-spacing:normal;word-break:normal;word-wrap:normal;-moz-tab-size:4;-o-tab-size:4;tab-size:4;-webkit-hyphens:none;hyphens:none;line-height:1.4;padding:1.25rem 1.5rem!important;box-sizing:border-box;border-radius:6px;border:none!important}
body.dark-layout pre:has(>code),body.dark-layout pre.shiki{background-color:#3b3b3b!important;color:#e1e1e1}
.shiki>code{display:flex;flex-direction:column}
.shiki>code>.line{margin:0;height:20px;display:block;line-height:20px!important}
.shiki>code>.line>span{margin:0;height:20px;display:inline-block;line-height:20px!important}
.code-copy-wrapper{position:relative}
.code-copy-btn{position:absolute;top:8px;right:8px;z-index:2;padding:7px;border-radius:5px;border:none;background:#0000000d;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:opacity .2s ease,background .2s ease}
.code-copy-btn:hover{background:#0000004d}
.code-copy-btn.hover{opacity:0;pointer-events:none}
.code-copy-wrapper:hover .code-copy-btn.hover{opacity:1;pointer-events:auto}
.code-copy-btn.copied{background:#2ecc71}
.code-copy-btn svg{width:16px;height:16px}
.markdown-alert{padding:.5rem 1rem!important;border-left:.25rem solid;border-color:var(--border-color);margin-bottom:1rem;border-radius:0!important}
body.dark-layout .markdown-alert{color:#eee}
.markdown-alert>.markdown-alert-title{display:flex;flex-direction:row;align-items:center;font-weight:500;font-size:16px;line-height:1;color:var(--border-color);margin-bottom:16px;margin-top:8px!important}
details.markdown-alert>summary.markdown-alert-title{margin-bottom:8px!important;padding-bottom:0;border-bottom:0}
.markdown-alert[open]>summary{margin-bottom:16px!important}
.markdown-alert>summary{display:flex;align-items:center;cursor:pointer;list-style:none}
.markdown-alert>summary::-webkit-details-marker{display:none}
.markdown-alert>summary:after{content:"";margin-left:auto;width:0;height:0;border-left:6px solid currentColor;border-top:4px solid transparent;border-bottom:4px solid transparent;transition:transform .2s ease;transform:rotate(180deg);display:none}
.markdown-alert[open]>summary:after{transform:rotate(90deg)}
.markdown-alert .markdown-alert-icon{margin-right:.5em;fill:var(--border-color)}
.alert-expand-icon{transition:transform .2s ease;margin-left:5px}
.markdown-alert[open]>summary>.alert-expand-icon{transform:rotate(90deg)}
.markdown-alert.markdown-alert-note{--border-color: #0969da;background-color:#0969da0a}
body.dark-layout .markdown-alert.markdown-alert-note{--border-color: #1f6feb;background-color:#1f6feb0a}
.markdown-alert.markdown-alert-warning{--border-color: #9a6700;background-color:#9a67000a}
body.dark-layout .markdown-alert.markdown-alert-warning{--border-color: #9e6a03;background-color:#9e6a030a}
.markdown-alert.markdown-alert-important{--border-color: #8250df;background-color:#8250df0a}
body.dark-layout .markdown-alert.markdown-alert-important{--border-color: #8957e5;background-color:#8957e50a}
.markdown-alert.markdown-alert-caution{--border-color: #cf222e;background-color:#cf222e0a}
body.dark-layout .markdown-alert.markdown-alert-caution{--border-color: #da3633;background-color:#da36330a}
.markdown-alert.markdown-alert-tip{--border-color: #1a7f37;background-color:#1a7f370a}
body.dark-layout .markdown-alert.markdown-alert-tip{--border-color: #238636;background-color:#2386360a}
:root{--tabs-bg: #f8fafc;--tabs-border: #e5e7eb;--tab-text: #64748b;--tab-text-hover: #020817;--tab-hover-bg: #f1f5f9;--tab-active-bg: #ffffff;--tab-active-text: #020817;--body-bg: #ffffff;--body-text: #020817;--disabled-text: #94a3b8;--shadow-light: rgba(0, 0, 0, .02)}
body.dark-layout{--tabs-bg: #3b3b3b;--tabs-border: #555555;--tabs-border: #2c2c2c;--tab-text: #bfbfbf;--tab-text-hover: #ffffff;--tab-hover-bg: #343434;--tab-active-bg: #2f2f2f;--tab-active-text: #ffffff;--body-bg: #2f2f2f;--body-text: #f1f1f1;--disabled-text: #8a8a8a;--shadow-light: rgba(0, 0, 0, .4)}
header{transition:background-color .5s;box-shadow:0 0 5px #0000001a;background-color:var(--bg-main-color)}
@media screen and (max-width:500px){header{background-color:unset;box-shadow:none}}
header .beta-icon{position:relative;top:-14px;color:#ccc;font-size:11px;font-weight:400}
header .site-title{font-family:helvetica neue,helvetica,arial,sans-serif;font-weight:700;font-size:24px;margin-right:6px}
header div.color-theme-switcher{padding:0 5px;color:var(--link-hover-color);position:absolute;right:10px;cursor:pointer}
header .search-box{margin-left:auto;position:relative;max-width:290px;transition:all 1s ease-in-out;flex:0 1 170px}
header .search-box:hover{flex:1 1 170px}
header .search-box #search-site2{width:100%;transition:all .5s ease-in-out}
header .search-box input[type=text]:focus{border-color:#2ea44f}
header .search-box .search-icon{position:absolute;top:7px;right:6px}
header .search-box .search-hint{position:absolute;z-index:999;top:33px;left:0;width:100%;box-sizing:border-box;display:none;background-color:var(--bg-main-color);border-radius:4px;padding:5px 10px;box-shadow:#0000003d 0 3px 8px;overflow:hidden}
header .search-box .search-hint a{display:block;height:30px;line-height:30px;word-break:keep-all;padding:0 5px}
header .search-box .search-hint a:hover,header .search-box .search-hint .selected-search-hint{color:#2ea44f}
header .search-box .search-hint a:nth-last-child(n+2){border-bottom:1px solid rgba(0,0,0,.1)}
header .search-box .search-hint:has(a:hover) .selected-search-hint:not(:hover){color:unset}
#nsk-head{display:flex;align-items:center}
@media screen and (max-width:500px){#nsk-head{background-color:var(--bg-main-color);box-shadow:0 0 5px #0000001a}}
#nsk-head .nav-menu{margin-left:0;height:40px;display:flex;align-items:center}
@media screen and (max-width:500px){#nsk-head .nav-menu{height:30px}}
@media screen and (max-width:500px){.nav-menu{flex:1;font-size:14px}.nav-menu .iconpark-icon{width:14px;height:14px}.nav-menu .meta-button{background-color:#000;width:30px;text-align:center;margin:0 5px 0 0}}
.nav-menu li{margin:0 8px}
@media screen and (max-width:500px){.nav-menu li{margin:0 5px;height:30px;line-height:30px}}
.nav-menu .current-category{font-weight:700}
.nav-menu .right-button-group{border-left:1px solid #333}
@media screen and (max-width:500px){.nav-menu .right-button-group{margin:0;padding:0 9px;text-align:center;border-left:1px solid #cccccc}}
.head-nav .dropdown>ul{position:absolute;display:none;background-color:var(--bg-main-color);border:1px solid #ccc}
.head-nav .dropdown>ul li{padding:2px 4px}
.head-nav .dropdown>ul li:hover{text-decoration:underline}
.head-nav .dropdown:hover>ul{display:block}
.mobile-nav{margin:9px 4px 0;border-radius:4px;display:flex;flex-wrap:wrap;background-color:var(--bg-main-color);box-shadow:0 0 3px #0000001a}
.mobile-nav li{margin:3px 6px}
.mobile-nav .current-category{font-weight:700}
.site-title .title-text{font-family:ui-sans-serif,system-ui,sans-serif,"Apple Color Emoji","Segoe UI Emoji",Segoe UI Symbol,"Noto Color Emoji"}
@media screen and (min-width:500px){body>header{position:fixed;z-index:10;left:0;top:0;width:100%}section#nsk-frame{margin-top:40px}}
#nsk-frame{margin:0 auto;width:100%;min-height:100vh;background-color:unset;box-shadow:unset;overflow:hidden;position:relative;border-radius:0}
#nsk-body{padding:25px 30px;box-sizing:border-box;margin-top:15px;margin-bottom:20px;background-color:var(--bg-main-color);transition:background-color .5s;border-radius:1rem;box-shadow:#0000003d 0 3px 8px;position:relative;display:flex}
@media screen and (max-width:500px){#nsk-body{padding:20px 3px;margin-left:4px;margin-right:4px;margin-top:9px;border-radius:4px;position:relative}}
#nsk-body-left{flex:1;min-width:0;box-sizing:border-box;padding-right:20px}
@media screen and (max-width:500px){#nsk-body-left{padding-right:0}}
#nsk-body-left .post-list-controler{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
#nsk-body-left .post-list .post-list-item{padding:8px;border-bottom:1px solid rgba(0,0,0,.05);position:relative;display:flex}
@media screen and (max-width:500px){#nsk-body-left .post-list .post-list-item{padding:4px 8px}}
#nsk-body-left .post-list .post-list-item .post-list-content{margin-left:10px}
#nsk-body-left .post-list .post-list-item .post-title{font-weight:700;font-size:14px}
#nsk-body-left .post-list .post-list-item .post-info{font-size:11px;color:var(--link-color)}
#nsk-body-left .post-list .post-list-item .post-info .info-item:first-child{margin-left:0}
#nsk-body-left .post-list .post-list-item .post-info .info-item{margin-left:4px;margin-right:4px;white-space:nowrap}
#nsk-body-left .post-list .post-list-item .post-info .info-item *{vertical-align:middle}
#nsk-body-left .post-list .post-list-item .post-category{position:absolute;height:20px;line-height:20px;right:13px;bottom:8px;padding:0 4px;border:none;border-radius:2px;background:var(--bg-sub-color);color:unset;box-shadow:0 0 2px #00000080}
#nsk-body-left #content{overflow:hidden;padding-top:1rem}
#nsk-body-left .sorter{margin:0 8px;display:inline-flex;overflow:hidden;border-radius:3px;border:1px solid #737373;background-color:#888}
#nsk-body-left .sorter>a{cursor:pointer;display:block;background-color:var(--bg-main-color);padding:0 5px}
#nsk-body-left .sorter>a.selected{background-color:#888;color:var(--bg-main-color)}
#nsk-body-left .post-list-item:has(.pined):has([href="/categories/promotion"]){background:linear-gradient(45deg,#ff6a2a0f,#f4c7500f)}
#nsk-right-panel-container{flex:0 0 260px}
@media screen and (max-width:1200px){#nsk-right-panel-container{flex:0 0 200px}}
@media screen and (max-width:800px){#nsk-right-panel-container{display:none}}
@media screen and (min-width:1360px){#nsk-right-panel-container .category-list{display:none}}
#nsk-right-panel-container .nsk-panel{border-radius:1px;color:#888;padding:6px 10px;margin:0 0 10px;box-shadow:#0000001a 0 0 5px,#0000001a 0 0 1px}
#nsk-right-panel-container .nsk-panel h4{color:var(--text-color);margin:0}
#nsk-right-panel-container .nsk-panel h4>*{vertical-align:middle}
#nsk-right-panel-container .nsk-panel ul{padding-left:10px}
#nsk-right-panel-container .nsk-panel ul li{line-height:24px;height:24px;padding-left:10px}
#nsk-right-panel-container .nsk-panel ul li:nth-last-child(n+2){border-bottom:1px solid rgba(0,0,0,.06)}
#nsk-right-panel-container .nsk-panel ul .iconpark-icon{margin-right:5px}
.nsk-new-member-board{display:flex;flex-wrap:wrap;padding:5px 0}
.nsk-new-member-board .new-member-item{width:60px;text-align:center;overflow:hidden;font-size:12px}
@media screen and (max-width:1200px){.nsk-new-member-board .new-member-item{width:44px;text-align:center;overflow:hidden}}
#nsk-left-panel-container{position:fixed;left:calc(50% - 710px);top:55px;width:150px}
@media screen and (max-width:1360px){#nsk-left-panel-container{display:none}}
#nsk-left-panel-container .category-list{width:100px;margin-left:auto;font-size:14px;background-color:var(--bg-main-color);box-shadow:2px 0 8px #00000014;border-radius:12px;overflow:hidden;transition:left .3s ease;z-index:100}
#nsk-left-panel-container .category-list h4{margin:0;height:30px;line-height:30px;text-align:center;background-color:#0000000d;display:none}
#nsk-left-panel-container .category-list h4 svg{width:18px;height:18px}
#nsk-left-panel-container .category-list ul{text-align:center;list-style:none;margin:0}
#nsk-left-panel-container .category-list li:first-child>a{padding-top:8px}
#nsk-left-panel-container .category-list li:last-child>a{padding-bottom:8px}
#nsk-left-panel-container .category-list a{display:flex;align-items:center;justify-content:center;padding:6px 0;color:#666;text-decoration:none;transition:background .2s,color .2s}
.dark-layout #nsk-left-panel-container .category-list a{color:#999}
#nsk-left-panel-container .category-list a svg{margin-right:6px}
#nsk-left-panel-container .category-list a:hover,#nsk-left-panel-container .category-list .current-category a{background:#f1f3f5;color:#0dbc79}
.dark-layout #nsk-left-panel-container .category-list a:hover,.dark-layout #nsk-left-panel-container .category-list .current-category a{background-color:#00000026}
#nsk-left-panel-container .category-list a svg{width:16px;height:16px;fill:currentColor;vertical-align:middle}
#nsk-left-panel-container .category-list li:not(.current-category){opacity:.5;transition:opacity .3s ease}
#nsk-left-panel-container .category-list li:hover:not(.current-category){opacity:1}
footer{width:100%;position:relative;height:auto;background-color:#333}
.contain{display:flex;flex-wrap:wrap;justify-content:space-between;padding:0 20px;box-sizing:border-box}
footer .col{height:auto;box-sizing:border-box;padding-bottom:20px}
footer .col .group-head-link{margin:0;font-family:inherit;font-size:14px;line-height:17px;padding:20px 0 5px;color:#edd6ac;font-weight:700;text-transform:uppercase;letter-spacing:.25em}
footer .col ul{list-style-type:none;margin:0;padding:0}
footer .col ul li{color:#999;font-size:14px;font-family:inherit;font-weight:700;padding:5px 0;cursor:pointer;transition:.2s;-webkit-transition:.2s;-moz-transition:.2s}
.social ul li{display:inline-block;padding-right:5px}
footer .col ul li:hover{color:#fff;transition:.1s;-webkit-transition:.1s;-moz-transition:.1s}
.clearfix{clear:both}
.footer-sep{width:100%}
.foot{width:100%;text-align:center;border-top:1px solid rgba(255,255,255,.1)}
@media only screen and (min-width:1280px){.contain{width:1200px;margin:0 auto}}
@media only screen and (max-width:1139px){.contain .social{display:block}.social .group-head-link{margin:0}}
@media only screen and (max-width:950px){footer .col{width:33%}footer .col .group-head-link{font-size:14px}footer .col ul li{font-size:13px}.col.pc{display:none}}
@media only screen and (max-width:500px){.head{height:30%}.rool{font-size:60px}footer .col{width:50%}footer .col .group-head-link{font-size:14px}footer .col ul li{font-size:13px}}
@media only screen and (max-width:340px){footer .col{width:100%}}
@keyframes drop{0%{opacity:0;transform:translateY(-80px)}to{opacity:1;transform:translateY(0)}}
.nsk-pager a,.nsk-pager span{border:1px solid rgba(0,0,0,.01);margin:0 2px}
.nsk-pager.pager-bottom{margin-top:10px}
.nsk-pager .pager-next,.nsk-pager .pager-prev{color:#888}
.nsk-pager span.pager-next,.nsk-pager span.pager-prev{cursor:not-allowed;opacity:.3}
.nsk-pager .pager-next,.nsk-pager .pager-prev,.nsk-pager .pager-pos{color:#888;border-radius:3px;display:inline-block;min-width:18px;height:18px;line-height:18px;vertical-align:middle;text-align:center;box-sizing:border-box;font-family:monospace;font-size:16px}
@media screen and (min-width:500px){.nsk-pager .pager-next:hover,.nsk-pager .pager-prev:hover,.nsk-pager .pager-pos:hover{background-color:#0000001a}.dark-layout .nsk-pager .pager-next:hover,.dark-layout .nsk-pager .pager-prev:hover,.dark-layout .nsk-pager .pager-pos:hover{background-color:#ffffff1a}}
.nsk-pager .pager-pos.pager-cur{cursor:not-allowed;background-color:var(--bg-sub-color)!important;color:#888;box-shadow:#0000001f 0 1px 3px,#0000003d 0 1px 2px,#1b1f2326 0 0 0 1px}
.nsk-pager .ellipsis{font-family:Arial,Helvetica,sans-serif}
.role-tag{margin-left:4px;margin-right:4px;padding:0 3px;border:1px solid var(--text-color);color:var(--text-color);border-radius:3px;font-family:-apple-system,BlinkMacSystemFont,Helvetica Neue,PingFang SC,Microsoft YaHei,Source Han Sans SC,Noto Sans CJK SC,WenQuanYi Micro Hei,sans-serif}
.role-tag.role-admin{color:#fafafa;background-color:#2ea44f;border:1px solid #2ea44f}
.role-tag.role-dev{background:linear-gradient(45deg,#ef00ff,#001fff);border:1px solid #920f9b;color:#fafafa}
.role-tag.role-creater{color:#fafafa;background-color:#222;border:1px solid #222}
.role-tag.role-provider,.role-tag.role-ai-service,.role-tag.role-isp-service{color:#c05621;background-color:#fbd38d;border:1px solid #fbd38d}
.role-tag.role-agency{border:#bb551d 1px solid;background-color:#bb551d;color:#fff}
.role-tag.role-partner{background-color:#338fc6;border-color:#338fc6;color:#fff}
.role-tag.role-channel-owner,.role-tag.role-blog-owner{color:#fff;background-color:#00a7ff;border:1px solid #00a7ff}
.role-tag.role-fraud,.role-tag.role-banned,.role-tag.role-suspend{border:1px solid #d74c4c;color:#d74c4c}
.role-tag.role-arrange{background-color:#4158d0;background-image:linear-gradient(43deg,#4158d0,#c850c0 46%,#ffcc70);border:1px solid #FFCC70;color:#fff}
.role-partner{background-color:#338fc6;border-color:#338fc6;color:#fff}
.role-recycler{display:inline-block;border-radius:25px;font-weight:700;color:#fff;border:none}
.role-recycler{position:relative;padding-left:26px;padding-right:10px;background:linear-gradient(135deg,#3e4e3e,#2f3a2f)}
.role-recycler span:before{content:"\u267B";position:absolute;left:6px;top:50%;transform:translateY(-55%);font-size:16px;color:#76ff03;opacity:.7;vertical-align:middle}
.provider-grid-container{display:flex;flex-wrap:wrap;align-items:center;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}
.provider-grid-container .provider{height:100px;width:20%;box-sizing:border-box;padding:0 10px;margin-bottom:20px;display:flex;align-items:center;justify-content:center;border-right:1px solid rgba(0,0,0,.3);transition:all .5s;background-color:#0000001a}
.provider-grid-container .provider:nth-child(5n){border-right:none}
.provider-grid-container .provider:hover{background-color:#0003}
@media screen and (max-width:500px){.provider-grid-container .provider{width:33.3%}.provider-grid-container .provider:nth-child(3n){border-right:none}.provider-grid-container .provider:nth-child(5n){border-right:1px solid rgba(0,0,0,.3)}}
.nsk-post-wrapper .content-item{border-bottom:1px solid rgba(0,0,0,.05);padding:8px;position:relative}
.nsk-post-wrapper .floor-link-wrapper{position:absolute;right:0}
@media screen and (max-width:500px){.nsk-post-wrapper .floor-link{right:5px}}
.nsk-post-wrapper .pined-comment-badge{width:16px;height:16px;border-radius:50%;background-color:#2ea44f;color:#fff;padding:3px;box-shadow:2px 2px 3px #18441473;vertical-align:-5px}
.nsk-post-wrapper .hot-badge{display:inline-block;vertical-align:middle;width:30px;height:30px;overflow:visible;background-image:url(/static/image/hot.svg);background-size:contain;background-repeat:no-repeat}
.nsk-post-wrapper .award-corner .corner-triangle{position:absolute;left:0;top:0;width:45px;height:45px;background-color:#efb20a;background:linear-gradient(#ffa001,#ff0);clip-path:polygon(100% 0,0 0,0 100%)}
@media screen and (max-width:500px){.nsk-post-wrapper .award-corner .corner-triangle{width:30px;height:30px}}
.nsk-post-wrapper .award-corner svg{position:absolute;left:5px;top:5px}
.nsk-post .post-title h1{margin:0 0 10px;padding:0 8px;font-size:18px}
.nsk-post .post-title h1>*{vertical-align:middle}
.nsk-post .post-title-link{color:var(--text-color)}
.nsk-post .post-title-link:hover{color:var(--link-color)}
.nsk-content-meta-info{display:flex}
.nsk-content-meta-info .avatar-wrapper{margin:0 10px 4px 0}
.nsk-content-meta-info .author-info,.nsk-content-meta-info .content-info{font-size:11px}
.nsk-content-meta-info .author-info>*,.nsk-content-meta-info .content-info>*{vertical-align:middle}
.nsk-content-meta-info .content-info{color:#858585}
.nsk-content-meta-info .author-name{font-size:15px;font-weight:700}
.nsk-content-meta-info .is-poster{padding:0 3px;border:1px solid #00eaff;color:#00eaff;border-radius:3px}
.nsk-content-meta-info .date-updated,.nsk-content-meta-info .content-category{margin-left:4px}
.signature{border-top:1px dashed #e2e2e2;color:#787878;max-height:44px;overflow:hidden;padding-top:5px}
.signature a{color:#55b786}
.signature a:hover{color:#23dc7f}
.signature strong{font-weight:400}
.signature>*{opacity:.5;transition:opacity .2s}
.signature:hover>*{opacity:.7}
.signature{max-height:44px;overflow:hidden}
#fast-nav-button-group{position:fixed;right:50px;right:calc(50% - 590px);z-index:99;bottom:40px}
@media screen and (max-width:500px){#fast-nav-button-group{right:30px}}
#fast-nav-button-group .nav-item-btn{position:absolute;right:0}
#fast-nav-button-group .nav-item-btn:nth-last-child(1){bottom:0}
#fast-nav-button-group .nav-item-btn:nth-last-child(2){bottom:40px}
#fast-nav-button-group .nav-item-btn:nth-last-child(3){bottom:80px}
.nav-item-btn{display:none;width:30px;height:30px;justify-content:center;align-items:center;box-sizing:border-box;border:1px solid var(--glass-color);border-radius:20%;background-color:var(--bg-main-color);box-shadow:0 0 10px #0000004d}
@media screen and (max-width:500px){.nav-item-btn{box-shadow:none;border:1px solid rgba(0,0,0,.15)}}
.nav-item-btn .iconpark-icon{width:26px;height:26px;color:#999;cursor:pointer}
@media screen and (min-width:500px){.nav-item-btn .iconpark-icon:hover{color:var(--link-hover-color)}}
#back-to-parent{display:flex}
.post-content img{cursor:pointer}
.image-box{cursor:pointer;z-index:9999;background-color:#000c;top:50%;transform:translateY(-50%) translate(-50%);left:50%;position:fixed;padding:0 10%;box-sizing:border-box;width:100%;overflow:auto;height:100%;line-height:100vh}
@media screen and (max-width:500px){.image-box{padding:0}}
.image-box img{max-width:100%;margin:auto;vertical-align:middle}
.image-box::-webkit-scrollbar{height:5px;width:5px;background:#ffffff1a}
.image-box::-webkit-scrollbar-thumb{background:#fff3;-webkit-border-radius:1ex;-webkit-box-shadow:0px 1px 2px rgba(255,255,255,.75)}
.image-box::-webkit-scrollbar-corner{background:#ffffff1a}
body.dark-layout{--dark-color: #333;--fade-color: #555;--gray-color: #888;--main-color: #2ea44f;--sub-color: #45ca6b;--text-color: #aaa;--link-color: #c5c5c5;--link-hover-color: #fcfcfc;--bg-main-color: #272727;--bg-sub-color: #3b3b3b;--glass-color: rgba(255, 255, 255, .05)}
.dark-layout.bg1,.dark-layout.bg2{background-color:#8c8f95}
@media only screen and (max-width:500px){.dark-layout.bg1,.dark-layout.bg2{background-color:#555659}}
@media only screen and (min-width:500px){.dark-layout.bg1{background-image:linear-gradient(var(--fade-color) 1px,transparent 1px),linear-gradient(to right,var(--fade-color) 1px,transparent 1px);background-size:32px 32px}.dark-layout.bg2{background:linear-gradient(135deg,rgba(101,101,101,.333) 25%,transparent 25%) -40px 0px / 80px 80px,linear-gradient(225deg,#656565 25%,transparent 25%) -40px 0px / 80px 80px,linear-gradient(315deg,rgba(101,101,101,.333) 25%,transparent 25%) 0px 0px / 80px 80px,linear-gradient(45deg,#656565 25%,#3b3b3b 25%) 0px 0px / 80px 80px}}
.dark-layout #nsk-body{box-shadow:0 0 8px #000000b3}
@media only screen and (max-width:500px){.dark-layout #nsk-body{box-shadow:0 0 8px #00000073}}
.dark-layout .user-card .user-stat{background-color:var(--bg-sub-color)!important;color:var(--text-color)!important}
.dark-layout .user-card .user-stat a{color:var(--link-color)!important}
.dark-layout .user-card .user-stat a:hover{color:var(--link-hover-color)!important}
.dark-layout .hover-user-card{background-color:#333!important}
.dark-layout .avatar-normal{box-shadow:0 0 2px #00000080}
.dark-layout .btn{background-color:#158736!important}
.dark-layout .btn:hover{background-color:#23af4a!important}
.dark-layout .md-editor{color:#ddd;background-color:var(--bg-sub-color)}
.dark-layout .md-editor .title-input:hover,.dark-layout .md-editor .content-area #markdown-input:hover{outline:#1f1f1f 1px solid!important}
.dark-layout .md-editor .tab-select,.dark-layout .md-editor textarea,.dark-layout .md-editor .title-input,.dark-layout .md-editor #mde-title{color:#ddd;background-color:var(--bg-sub-color)}
.dark-layout .md-editor textarea,.dark-layout .md-editor #mde-title{color:#ddd}
.dark-layout .md-editor #mde-title::-moz-placeholder{color:#bbb!important}
.dark-layout .md-editor #mde-title::placeholder{color:#bbb!important}
.dark-layout .md-editor ::-moz-placeholder{color:#575757!important}
.dark-layout .md-editor ::placeholder{color:#575757!important}
.dark-layout .md-editor .expression{background-color:#515151!important}
.dark-layout header{box-shadow:0 0 6px #000c}
@media screen and (max-width:500px){.dark-layout header{box-shadow:none}}
.dark-layout #nsk-head{display:flex;align-items:center}
@media screen and (max-width:500px){.dark-layout #nsk-head{box-shadow:0 0 5px #00000073}}
.dark-layout .mobile-nav{box-shadow:0 0 3px #00000073}
@media screen and (max-width:500px){.dark-layout .nav-menu .right-button-group{border-left:1px solid rgba(0,0,0,.3)!important}.dark-layout .nav-menu .meta-button{background-color:#074d26}}
.dark-layout #nsk-body-left .post-list .post-list-item{border-bottom:1px solid rgba(0,0,0,.3)}
.dark-layout #nsk-right-panel-container .nsk-panel ul li:nth-last-child(n+2){border-bottom:1px solid rgba(0,0,0,.15)}
.dark-layout .nsk-panel{box-shadow:0 0 5px #0006!important}
.dark-layout .post-content{color:var(--text-color)}
.dark-layout .post-content h2,.dark-layout .post-content hr{border-bottom:1px solid rgba(0,0,0,.3)}
.dark-layout .post-content h3,.dark-layout .post-content h4,.dark-layout .post-content h5,.dark-layout .post-content h6{color:#a4a8ae}
.dark-layout .post-content code,.dark-layout .post-content pre{background:#2e2e04;border:1px solid #56560b}
.dark-layout .post-content pre code{border:0;padding:0}
.dark-layout .post-content blockquote{background:#ffffff0d;border-left:4px solid rgba(255,255,255,.1)}
.dark-layout .post-content table{background:#323232;border:1px solid #1e1d1d}
.dark-layout .post-content table thead th{background:#333435}
.dark-layout .post-content table thead th,.dark-layout .post-content table td,.dark-layout .post-content table table th{border-bottom:1px solid #1e1d1d;border-right:1px solid #1e1d1d}
.dark-layout .signature{border-top:1px dashed rgba(0,0,0,.3)}
.dark-layout #left-slide-panel{background-color:#0a3228!important}
.dark-layout .skeleton{background:#444;animation:loading2 2s ease infinite}
@keyframes loading2{0%{background-size:300% 100%;background-image:linear-gradient(100deg,#3f3f3f 40%,#2f2f2f,#3f3f3f 60%);background-position:100% 50%}to{background-size:300% 100%;background-image:linear-gradient(100deg,#3f3f3f 40%,#2f2f2f,#3f3f3f 60%);background-position:0 50%}}
.dark-layout .ruling-log table tr,.dark-layout .invite-panel table tr,.dark-layout .block-list table tr,.dark-layout .credit-table table tr{border:1px solid #505050}
.dark-layout .nsk-friends,.dark-layout .nsk-providers{color:#ddd}
.dark-layout .nsk-friends a,.dark-layout .nsk-providers a{font-weight:700;color:#ddd}
.dark-layout .nsk-friends a:hover,.dark-layout .nsk-providers a:hover,.dark-layout .head-info{color:#fff}
.dark-layout .pure-form legend{color:var(--text-color);border-bottom:1px solid rgba(0,0,0,.4)}
.dark-layout .pure-form input[type=text],.dark-layout .pure-form input[type=password],.dark-layout .pure-form input[type=email],.dark-layout .pure-form input[type=number],.dark-layout .pure-form textarea{background-color:var(--bg-sub-color);box-shadow:inset 0 1px 3px #0006;border:1px solid var(--bg-sub-color);color:#eee}
.dark-layout .pure-form .pure-button{background-color:#858585;color:#eee}
.dark-layout .pure-form .iconpark-icon{color:#eee!important}
.dark-layout #search-site2{background-color:#555;border:1px solid #666}
.dark-layout .nsk-notification .app-title{color:#d5d5d5}
.dark-layout .message-item .content-column .content{background-color:#2d3730!important}
.dark-layout .message-input textarea{background-color:var(--bg-sub-color)!important;color:var(--text-color)}
.dark-layout .comment-menu .menu-item:hover{color:#ccc!important}
.cm-fat-cursor{caret-color:transparent}
@keyframes blink{50%{background-color:transparent}}
.cm-tab{display:inline-block;text-decoration:inherit}
.cm-s-default .cm-header{color:#00f}
.cm-s-default .cm-quote{color:#090}
.cm-negative{color:#d44}
.cm-positive{color:#292}
.cm-header,.cm-strong{font-weight:700}
.cm-em{font-style:italic}
.cm-link{text-decoration:underline}
.cm-strikethrough{text-decoration:line-through}
.cm-s-default .cm-keyword{color:#708}
.cm-s-default .cm-atom{color:#219}
.cm-s-default .cm-number{color:#164}
.cm-s-default .cm-def{color:#00f}
.cm-s-default .cm-variable-2{color:#05a}
.cm-s-default .cm-variable-3,.cm-s-default .cm-type{color:#085}
.cm-s-default .cm-comment{color:#a50}
.cm-s-default .cm-string{color:#a11}
.cm-s-default .cm-string-2{color:#f50}
.cm-s-default .cm-meta,.cm-s-default .cm-qualifier{color:#555}
.cm-s-default .cm-builtin{color:#30a}
.cm-s-default .cm-bracket{color:#997}
.cm-s-default .cm-tag{color:#170}
.cm-s-default .cm-attribute{color:#00c}
.cm-s-default .cm-hr{color:#999}
.cm-s-default .cm-link{color:#00c}
.cm-s-default .cm-error,.cm-invalidchar{color:red}
.cm-searching{background-color:#ffa;background-color:#ff06}
.cm-force-border{padding-right:.1px}
.cm-tab-wrap-hack:after{content:""}
#code-mirror-editor{height:100%}
.cm-s-nsk .cm-header{color:var(--text-color)}
.cm-s-nsk .cm-header-1{color:#2ea44f}
.cm-s-nsk .cm-variable-2{color:#166c9d}
.cm-s-nsk .cm-s-default .cm-quote{color:#9fab3a}
.cm-s-nsk .cm-link,.cm-s-nsk .cm-link+.cm-url{color:#0dbc79}
.mde-toolbar[data-v-ef03aa6c]{border-top:1px solid rgba(0,0,0,.1);box-sizing:border-box;padding:0 10px;line-height:1;height:28px;display:flex;align-items:center}
@media screen and (max-width:450px){.mde-toolbar[data-v-ef03aa6c]{padding:0;display:flex;justify-content:space-around}}
@media screen and (max-width:500px){.mde-toolbar[data-v-ef03aa6c]{padding:0 5px}}
.mde-toolbar .toolbar-item[data-v-ef03aa6c],.mde-toolbar .sep[data-v-ef03aa6c]{margin:0 2px}
.mde-toolbar .toolbar-item[data-v-ef03aa6c]{padding:4px 3px;border-radius:2px;cursor:pointer;color:#777}
.dark-layout .mde-toolbar .toolbar-item[data-v-ef03aa6c]{color:#aaa}
.mde-toolbar .toolbar-item[data-v-ef03aa6c]:hover{background-color:#0000000d}
.mde-toolbar .sep[data-v-ef03aa6c]{border-right:1px solid rgba(0,0,0,.2);height:22.4px}
.title-input[data-v-4eb2f640]{padding:5px 20px;border-bottom:1px solid rgba(0,0,0,.1);border-top-left-radius:5px;border-top-right-radius:5px;overflow:hidden}
.title-input input[data-v-4eb2f640]{width:100%;border:none;height:20px;line-height:20px;font-size:16px;font-weight:700}
.title-input[data-v-4eb2f640]:hover{outline:#b4cdb9 1px solid}
.md-editor[data-v-4eb2f640]{margin:30px 8px;border-radius:5px;box-shadow:0 0 3px #0000004d;background-color:var(--bg-sub-color);height:unset!important}
.tab-select[data-v-4eb2f640]{display:flex;align-items:center;padding:0 1.5rem;color:#777;background-color:#f8f8f8}
@media screen and (max-width:500px){.tab-select[data-v-4eb2f640]{padding:0 12px}}
.tab-select .tab-option[data-v-4eb2f640]{font-size:14px;line-height:30px;height:30px;cursor:pointer;padding:0 10px}
@media screen and (max-width:500px){.tab-select .tab-option.tab-option-item-2[data-v-4eb2f640]{display:none}}
.editor-top-button[data-v-4eb2f640]{line-height:1;display:block;padding:4px;margin:0 2px;border-radius:3px}
#editor-body[data-v-4eb2f640]{background-color:var(--bg-sub-color)}
#editor-body.fullscreen-editor[data-v-4eb2f640]{display:flex;flex-direction:column;overflow:auto;position:fixed;top:0;left:0;box-sizing:border-box;width:100%;height:100vh;z-index:99999}
#editor-body.fullscreen-editor #cm-editor-wrapper[data-v-4eb2f640]{height:unset}
#editor-body #cm-editor-wrapper[data-v-4eb2f640]{height:250px;width:100%}
#editor-body #cm-editor-wrapper.split-view-item[data-v-4eb2f640]{width:50%}
.content-area[data-v-4eb2f640]{min-height:250px;border-top:1px solid rgba(0,0,0,.1);border-bottom:1px solid rgba(0,0,0,.1)}
.content-area #markdown-input[data-v-4eb2f640]{border:none;width:100%;height:250px;box-sizing:border-box;resize:none;line-height:1.5;padding:.5rem}
.content-area #markdown-input[data-v-4eb2f640]:hover{outline:#b4cdb9 1px solid}
.content-area #markdown-input[data-v-4eb2f640]::-moz-placeholder{color:#ccc}
.content-area #markdown-input[data-v-4eb2f640]::placeholder{color:#ccc}
.content-area .markHtml-wrapper[data-v-4eb2f640]{padding:1rem 1.3rem;width:100%;box-sizing:border-box}
.content-area .markHtml-wrapper.split-view-item[data-v-4eb2f640]{padding:0}
.fullscreen-editor .content-area[data-v-4eb2f640]{flex:1}
.split-view-container[data-v-4eb2f640]{display:flex}
.split-view-container .split-view-item[data-v-4eb2f640]{overflow:auto;height:100%;width:50%}
.split-view-container .split-view-item[data-v-4eb2f640]:nth-child(2){border-left:1px solid rgba(0,0,0,.1);box-sizing:border-box;padding-left:10px}
.topic-select[data-v-4eb2f640]{display:flex;justify-content:space-between;align-items:center;padding:0 1.5rem;font-size:14px;line-height:30px;height:30px}
.topic-select .submit[data-v-4eb2f640]{padding:0 1rem;font-size:14px;line-height:25px;height:25px;border-radius:4px}
.topic-select .iconpark-icon[data-v-4eb2f640]{width:18px;height:18px;color:#333}
.topic-select label[data-v-4eb2f640]{margin-right:10px}
@media screen and (max-width:500px){.topic-select label[data-v-4eb2f640]{display:none}}
.button-3[data-v-4eb2f640]{-webkit-appearance:none;-moz-appearance:none;appearance:none;background-color:#2ea44f;border:1px solid rgba(27,31,35,.15);border-radius:6px;box-shadow:#1b1f231a 0 1px;box-sizing:border-box;color:#fff;cursor:pointer;display:inline-block;font-family:-apple-system,system-ui,Segoe UI,Helvetica,Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji";font-size:14px;font-weight:600;line-height:20px;padding:6px 16px;position:relative;text-align:center;text-decoration:none;-moz-user-select:none;user-select:none;-webkit-user-select:none;touch-action:manipulation;vertical-align:middle;white-space:nowrap}
.button-3[data-v-4eb2f640]:focus:not(:focus-visible):not(.focus-visible){box-shadow:none;outline:none}
.button-3[data-v-4eb2f640]:hover{background-color:#2c974b}
.button-3[data-v-4eb2f640]:focus{box-shadow:#2ea44f66 0 0 0 3px;outline:none}
.button-3[data-v-4eb2f640]:disabled{background-color:#94d3a2;border-color:#1b1f231a;color:#fffc;cursor:default}
.button-3[data-v-4eb2f640]:active{background-color:#298e46;box-shadow:#14462033 0 1px inset}
@keyframes wait-send-4eb2f640{0%{box-shadow:none}50%{box-shadow:0 0 8px gray}to{box-shadow:none}}
.wait-botton[data-v-4eb2f640]{animation-name:wait-send-4eb2f640;animation-duration:1.5s;animation-iteration-count:infinite}
select[data-v-4eb2f640]:focus,button[data-v-4eb2f640]:focus{outline:#b4cdb9 1px solid}
.expression[data-v-4eb2f640]{display:flex;align-items:center;padding:0 5px;height:30px;background-color:#f8f8f8;border-bottom:1px solid rgba(0,0,0,.05)}
.expression .exp-item[data-v-4eb2f640]{padding:0 5px;cursor:pointer;transition:all .3s}
.expression .exp-item[data-v-4eb2f640]:hover{transform:scale(1.1)}
.expression .exp-item.current-group[data-v-4eb2f640]{transform:scale(1.2)}
.exp-container[data-v-4eb2f640]{max-height:0;box-sizing:border-box;padding:0 10px;width:100%;display:flex;justify-content:space-around;align-items:center;flex-wrap:wrap;justify-items:flex-start;overflow:hidden;transition:max-height .5s}
.exp-container.open[data-v-4eb2f640]{padding:10px;display:flex;max-height:280px;overflow:auto}
.exp-container.cur-sticker-group-app[data-v-4eb2f640]{display:grid;grid-template-columns:repeat(auto-fill,100px);grid-column-gap:10px;justify-items:center;width:100%;padding:20px 30px}
@media screen and (max-width:560px){.exp-container.cur-sticker-group-app[data-v-4eb2f640]{padding:20px 0}}
.sticker[data-v-4eb2f640]{max-width:90px;padding:5px;cursor:pointer}
.sticker[data-v-4eb2f640]:hover{outline:3px dashed #afffe8}
.sticker-group-app[data-v-4eb2f640]{border-left:1px solid rgba(0,0,0,.05);padding-left:4px;margin-left:4px}
.terminal-container[data-v-1aeea7a5]{--terminal-border-color: gray;--terminal-border-color: #595bb6;--terminal-border-color: #2ea44f;--terminal-border-color: #b6a459;padding:0 4px 4px;background-color:var(--terminal-border-color);inset:222px 1055px 556px 481px;box-shadow:0 4px 30px #0000001a}
body.dark-layout .terminal-container[data-v-1aeea7a5]{--terminal-border-color: #3b3b3b;--terminal-border-color: #2ea44f;--terminal-border-color: #99894b}
.terminal-header[data-v-1aeea7a5]{height:30px;line-height:30px;color:#fff;font-family:monospace;position:relative;text-align:left;padding-left:30px;font-size:16px}
.terminal-header svg[data-v-1aeea7a5]{position:absolute;width:18px;height:18px;transform:translateY(-50%);top:50%}
.terminal-header svg.left[data-v-1aeea7a5]{left:6px}
.terminal-header svg.right[data-v-1aeea7a5]{right:6px;cursor:pointer}
.terminal-padding[data-v-1aeea7a5]{padding:8px;border-radius:4px;background-color:#282c34;overflow-x:auto;overflow-y:hidden}
.bottom-fold-button[data-v-1aeea7a5]{text-align:center;color:#fff;line-height:24px;height:24px;margin-bottom:-4px}
.bottom-fold-button svg[data-v-1aeea7a5]{cursor:pointer}
div.embedMode.terminal-container[data-v-1aeea7a5]{border-radius:6px;padding:1.25rem 1.5rem;--terminal-border-color: #282c34}
div.embedMode.terminal-container .terminal-padding[data-v-1aeea7a5]{padding:0;border-radius:0}
input[type=text][data-v-77b99359]:disabled{background-color:unset;color:#333}
.pure-form-message.invalid[data-v-77b99359]{color:#c51515}
fieldset[data-v-77b99359]{display:flex;gap:4px}
table[data-v-03857115]{border:1px solid #ccc;border-collapse:collapse;margin:0;padding:0;width:100%}
table tr[data-v-03857115]{border:1px solid #ddd;padding:5px}
table th[data-v-03857115],table td[data-v-03857115]{padding:10px;text-align:center}
table th[data-v-03857115]{font-size:14px;letter-spacing:1px;text-transform:uppercase}
.form-ui[data-v-03857115]{display:flex;align-items:center}
.form-ui[data-v-03857115]>*{margin-right:6px}
.form-ui label[data-v-03857115]{font-size:14px;padding:3px 8px;background:linear-gradient(45deg,#ffc225,#e79f0442);color:#333}
.form-ui input[type=number][data-v-03857115]{flex:1;max-width:80px;padding:6px 3px;border:1px solid rgba(0,0,0,.4)}
.form-ui .not-enough[data-v-03857115]{color:#d22424}
.risk-alert[data-v-e6c3cbc6]{display:flex;align-items:center;margin:0 20px 20px;gap:10px;padding:12px 14px;border-radius:12px;background:#fff8f1;border:1px solid #ffd8b5;color:#d46b08;font-size:14px;line-height:1.5;box-shadow:0 2px 8px #0000000a}
.risk-alert__icon[data-v-e6c3cbc6]{width:18px;height:18px;flex-shrink:0}
.risk-alert__text[data-v-e6c3cbc6]{flex:1}
.risk-alert__close[data-v-e6c3cbc6]{border:0;background:transparent;cursor:pointer;color:inherit;font-size:18px;line-height:1;opacity:.7}
.risk-alert__close[data-v-e6c3cbc6]:hover{opacity:1}
.fade-enter-active[data-v-e6c3cbc6],.fade-leave-active[data-v-e6c3cbc6]{transition:all .2s ease}
.fade-enter-from[data-v-e6c3cbc6],.fade-leave-to[data-v-e6c3cbc6]{opacity:0;transform:translateY(-6px)}
.contact-methods[data-v-0b46e99b]{margin:auto;display:flex;gap:16px}
.invite-link[data-v-0b46e99b]{color:#1e7bcf;font-weight:700;text-decoration:underline}
.pure-radio[data-v-0b46e99b]{display:flex;align-items:center;gap:8px}
#register[data-v-0b46e99b]{background:#fff;padding:30px;margin-top:30px;box-shadow:0 0 10px #0000001a}
#register h1[data-v-0b46e99b]{color:#2ea44f;margin-bottom:15px}
#register [for=password-reinput][data-v-0b46e99b]{margin:4px 0;display:inline-block;color:#555}
#register>form[data-v-0b46e99b]{margin:0 20px}
#register>form>fieldset input[type=email][data-v-0b46e99b],#register>form>fieldset input[type=text][data-v-0b46e99b],#register>form>fieldset input[type=password][data-v-0b46e99b]{width:100%}
#register>form>fieldset>legend[data-v-0b46e99b]{font-weight:700;font-size:1.1rem;margin-top:10px}
.pure-form-message.invalid[data-v-0b46e99b]{color:#c51515}
@keyframes vicp_progress{0%{background-position-y:0}to{background-position-y:40px}}
@keyframes vicp{0%{opacity:0;transform:scale(0) translatey(-60px)}to{opacity:1;transform:scale(1) translatey(0)}}
.e-ripple{position:absolute;border-radius:100%;background-color:#00000026;background-clip:padding-box;pointer-events:none;-webkit-user-select:none;-moz-user-select:none;user-select:none;transform:scale(0);opacity:1}
.e-ripple.z-active{opacity:0;transform:scale(2);transition:opacity 1.2s ease-out,transform .6s ease-out}
.personal-info[data-v-d9e1b90e]{padding:10px 20px}
.personal-info input[type=text][data-v-d9e1b90e]{max-width:450px;width:100%}
.personal-info textarea[data-v-d9e1b90e]{width:100%;line-height:1.5}
.avatar[data-v-d9e1b90e]{border-radius:9px;max-width:100px;box-shadow:0 0 4px #00000003}
.set-avatar[data-v-d9e1b90e]{height:200px;display:flex;justify-content:center;align-items:center}
.set-avatar a[data-v-d9e1b90e]{margin-left:2rem}
.pure-form legend[data-v-74e07c9b]{font-size:120%;font-weight:700}
.pure-form .pure-form-message.invalid[data-v-74e07c9b]{color:#c51515}
.pure-form input[type=email][data-v-74e07c9b],.pure-form input[type=text][data-v-74e07c9b],.pure-form input[type=password][data-v-74e07c9b]{width:100%;margin:5px 0}
.ip-list[data-v-74e07c9b],.password-config[data-v-74e07c9b]{margin:6px 20px;padding:10px;border-radius:3px;background-color:#000000b8;color:#fff}
.ip-list .ip-item[data-v-74e07c9b],.password-config .ip-item[data-v-74e07c9b]{display:flex;justify-content:space-between;align-items:center}
.ip-list .ip-item a[data-v-74e07c9b],.password-config .ip-item a[data-v-74e07c9b]{color:#c9c9c9}
.ip-list .ip-item a[data-v-74e07c9b]:hover,.password-config .ip-item a[data-v-74e07c9b]:hover{color:#fff}
.ip-list h3[data-v-74e07c9b],.password-config h3[data-v-74e07c9b]{font-weight:400}
.ip-list input[data-v-74e07c9b],.password-config input[data-v-74e07c9b]{width:100%}
.pure-radio[data-v-74e07c9b]{display:flex;align-items:center;gap:6px;margin-right:12px}
.pure-form legend[data-v-b8486335]{font-size:120%;font-weight:700}
.pure-form .pure-form-message.invalid[data-v-b8486335]{color:#c51515}
.pure-form input[type=email][data-v-b8486335],.pure-form input[type=text][data-v-b8486335],.pure-form input[type=password][data-v-b8486335]{width:100%;margin:5px 0}
.switch[data-v-e6a77079]{--switch-width: 36px;--switch-height: 18px;--switch-bg: rgb(131, 131, 131);--switch-checked-bg: #2ea44f;--switch-offset: calc((var(--switch-height) - var(--circle-diameter)) / 2);--switch-transition: all .2s cubic-bezier(.27, .2, .25, 1.51);--circle-diameter: 18px;--circle-bg: #fff;--circle-shadow: 1px 1px 2px rgba(146, 146, 146, .45);--circle-checked-shadow: -1px 1px 2px rgba(163, 163, 163, .45);--circle-transition: var(--switch-transition);--icon-transition: all .2s cubic-bezier(.27, .2, .25, 1.51);--icon-cross-color: var(--switch-bg);--icon-cross-size: 6px;--icon-checkmark-color: var(--switch-checked-bg);--icon-checkmark-size: 10px;--effect-width: calc(var(--circle-diameter) / 2);--effect-height: calc(var(--effect-width) / 2 - 1px);--effect-bg: var(--circle-bg);--effect-border-radius: 1px;--effect-transition: all .2s ease-in-out}
.switch input[data-v-e6a77079]{display:none}
.switch[data-v-e6a77079]{display:inline-block}
.switch svg[data-v-e6a77079]{transition:var(--icon-transition);position:absolute;height:auto}
.switch .checkmark[data-v-e6a77079]{width:var(--icon-checkmark-size);color:var(--icon-checkmark-color);transform:scale(0)}
.switch .cross[data-v-e6a77079]{width:var(--icon-cross-size);color:var(--icon-cross-color)}
.slider[data-v-e6a77079]{box-sizing:border-box;width:var(--switch-width);height:var(--switch-height);background:var(--switch-bg);border-radius:999px;display:flex;align-items:center;position:relative;transition:var(--switch-transition);cursor:pointer}
.circle[data-v-e6a77079]{width:var(--circle-diameter);height:var(--circle-diameter);background:var(--circle-bg);border-radius:inherit;box-shadow:var(--circle-shadow);display:flex;align-items:center;justify-content:center;transition:var(--circle-transition);z-index:1;position:absolute;left:var(--switch-offset)}
.slider[data-v-e6a77079]:before{content:"";position:absolute;width:var(--effect-width);height:var(--effect-height);left:calc(var(--switch-offset) + (var(--effect-width) / 2));background:var(--effect-bg);border-radius:var(--effect-border-radius);transition:var(--effect-transition)}
.switch input:checked+.slider[data-v-e6a77079]{background:var(--switch-checked-bg)}
.switch input:checked+.slider .checkmark[data-v-e6a77079]{transform:scale(1)}
.switch input:checked+.slider .cross[data-v-e6a77079]{transform:scale(0)}
.switch input:checked+.slider[data-v-e6a77079]:before{left:calc(100% - var(--effect-width) - (var(--effect-width) / 2) - var(--switch-offset))}
.switch input:checked+.slider .circle[data-v-e6a77079]{left:calc(100% - var(--circle-diameter) - var(--switch-offset));box-shadow:var(--circle-checked-shadow)}
.perferene-info[data-v-df99d35e]{padding:10px 20px}
.perferene-info input[type=text][data-v-df99d35e]{max-width:450px;width:100%}
.perferene-info textarea[data-v-df99d35e]{width:100%;line-height:1.5}
.configure-groups[data-v-df99d35e]{margin-left:30px}
.switch-wrapper[data-v-df99d35e]{display:flex;align-items:center;margin:10px 0}
.pure-radio[data-v-df99d35e]{display:inline-block;margin-right:10px}
.pure-radio[data-v-df99d35e] *{vertical-align:middle}
.storage-tip[data-v-df99d35e]{color:#fff;background-color:#258346;border-radius:2px;padding:0 2px;font-size:8px;align-self:flex-start;display:block;font-family:monospace;line-height:1.5}
.personal-info[data-v-24542578]{padding:10px 20px}
.personal-info input[type=text][data-v-24542578]{max-width:450px;width:100%}
.personal-info textarea[data-v-24542578]{width:100%;line-height:1.5}
.perferene-info[data-v-2f56b548]{padding:10px 20px}
.perferene-info input[type=text][data-v-2f56b548]{max-width:450px;width:100%}
.perferene-info textarea[data-v-2f56b548]{width:100%;line-height:1.5}
.configure-groups[data-v-2f56b548]{margin-left:30px}
.switch-wrapper[data-v-2f56b548]{display:flex;align-items:center;margin:10px 0}
.pure-radio[data-v-2f56b548]{display:inline-block;margin-right:10px}
.pure-radio[data-v-2f56b548] *{vertical-align:middle}
.storage-tip[data-v-2f56b548]{color:#fff;background-color:#258346;border-radius:2px;padding:0 2px;font-size:8px;align-self:flex-start;display:block;font-family:monospace;line-height:1.5}
table[data-v-55e00938]{border:1px solid #ccc;border-collapse:collapse;margin:0;padding:0;width:100%}
table tr[data-v-55e00938]{border:1px solid #ddd;padding:5px}
table th[data-v-55e00938],table td[data-v-55e00938]{padding:10px;text-align:center}
table th[data-v-55e00938]{font-size:14px;letter-spacing:1px;text-transform:uppercase}
table[data-v-55e00938]{max-width:1300px;margin:16px auto;background-color:var(--bg-main-color)}
.block-list[data-v-55e00938]{margin:30px auto;padding:15px;background-color:var(--bg-main-color);box-shadow:4px 4px 8px #0000001a}
.block-list h1[data-v-55e00938]{border-left:#333 5px solid;padding-left:10px;margin:20px 10px}
.twofa-card[data-v-289b4577]{width:100%;border:1px solid #e5e7eb;border-radius:14px;background:#ffffff80;padding:24px;box-sizing:border-box}
.twofa-header[data-v-289b4577]{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.twofa-title[data-v-289b4577]{margin:0;font-size:20px;font-weight:600;color:#111827}
.twofa-desc[data-v-289b4577]{margin:6px 0 0;font-size:14px;color:#6b7280}
.twofa-badge[data-v-289b4577]{height:28px;padding:0 12px;border-radius:999px;font-size:13px;font-weight:500;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap}
.twofa-badge.enabled[data-v-289b4577]{background:#dcfce7;color:#166534}
.twofa-badge.disabled[data-v-289b4577]{background:#cc7817;color:#fff}
.twofa-loading[data-v-289b4577]{margin-top:24px;font-size:14px;color:#6b7280}
.twofa-section[data-v-289b4577]{margin-top:24px}
.twofa-actions[data-v-289b4577]{margin-top:20px}
.btn[data-v-289b4577]{height:40px;padding:0 16px;border:none;border-radius:10px;font-size:14px;font-weight:500;cursor:pointer;transition:background .2s,opacity .2s}
.btn[data-v-289b4577]:disabled{opacity:.6;cursor:not-allowed}
.btn-primary[data-v-289b4577]{background:#111827;color:#fff}
.btn-primary[data-v-289b4577]:hover:not(:disabled){background:#1f2937}
.btn-danger[data-v-289b4577]{background:#dc2626;color:#fff}
.btn-danger[data-v-289b4577]:hover:not(:disabled){background:#b91c1c}
.twofa-divider[data-v-289b4577]{height:1px;background:#e5e7eb;margin:28px 0}
.twofa-setup[data-v-289b4577]{display:flex;flex-direction:column;gap:24px}
.twofa-step[data-v-289b4577]{display:flex;align-items:flex-start;gap:16px}
.step-index[data-v-289b4577]{width:28px;height:28px;border-radius:999px;background:#111827;color:#fff;font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.step-content[data-v-289b4577]{flex:1}
.step-title[data-v-289b4577]{font-size:15px;font-weight:600;color:#111827}
.step-desc[data-v-289b4577]{margin-top:4px;font-size:14px;color:#6b7280}
.qrcode-wrapper[data-v-289b4577]{margin-top:16px;width:220px;height:220px;border:1px solid #e5e7eb;border-radius:12px;padding:12px;box-sizing:border-box;background:#fff}
.secret-box[data-v-289b4577]{margin-top:12px;display:flex;align-items:center;gap:12px;padding:12px;border-radius:10px;background:#f9fafb;border:1px solid #e5e7eb}
.secret-box code[data-v-289b4577]{flex:1;font-size:13px;color:#111827;word-break:break-all}
.copy-btn[data-v-289b4577]{height:32px;padding:0 12px;border:1px solid #d1d5db;background:#fff;border-radius:8px;cursor:pointer;font-size:13px}
.copy-btn[data-v-289b4577]:hover{background:#f3f4f6}
.twofa-success[data-v-289b4577]{padding:14px 16px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:14px}
.twofa-tip[data-v-289b4577]{padding:14px 16px;border-radius:10px;background:#f9fafb;border:1px solid #e5e7eb;font-size:14px;color:#4b5563}
.twofa-error[data-v-289b4577]{margin-top:16px;padding:14px 16px;border-radius:12px;border:1px solid #fecaca;background:#fef2f2}
.twofa-error-content[data-v-289b4577]{display:flex;align-items:center;justify-content:space-between;gap:12px}
.twofa-error-text[data-v-289b4577]{color:#991b1b;font-size:14px}
.twofa-error-btn[data-v-289b4577]{height:32px;padding:0 12px;border:none;border-radius:8px;background:#dc2626;color:#fff;font-size:13px;cursor:pointer}
.twofa-error-btn[data-v-289b4577]:hover{background:#b91c1c}
.password-wrapper[data-v-289b4577]{margin-bottom:12px}
.password-input[data-v-289b4577]{width:100%;height:40px;border:1px solid #d1d5db;border-radius:10px;padding:0 12px;font-size:14px;box-sizing:border-box;background:#fff}
.password-input[data-v-289b4577]:focus{outline:none;border-color:#111827}
.head-container[data-v-b2c10319]{height:150px;padding:0 20px;margin-top:20px;margin-bottom:20px;border-radius:9px;display:flex;align-items:center;background-color:var(--glass-color);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);box-shadow:#0000001a 0 4px 6px -1px,#0000000f 0 2px 4px -1px}
@media screen and (max-width:500px){.head-container[data-v-b2c10319]{margin:20px 4px;box-shadow:#3c40434d 0 1px 2px,#3c404326 0 1px 3px 1px}}
.head-container .avatar-wrapper[data-v-b2c10319]{position:relative}
.head-container .avatar-wrapper .setting-icon[data-v-b2c10319]{position:absolute;right:-10px;bottom:-10px;width:50px;height:50px}
.head-container .word[data-v-b2c10319]{padding-left:14px;font-size:18px;line-height:1.2;color:var(--text-color)}
.head-container .username[data-v-b2c10319]{font-size:28px}
.avatar[data-v-b2c10319]{border-radius:9px;max-width:100px;box-shadow:0 0 4px #00000003}
.selector[data-v-b2c10319]{padding:20px;background-color:var(--glass-color);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);border-radius:9px;color:var(--text-color);margin-bottom:10px;display:flex;position:relative;overflow:hidden;box-shadow:#0000001a 0 4px 6px -1px,#0000000f 0 2px 4px -1px}
@media screen and (max-width:500px){.selector[data-v-b2c10319]{margin:0 4px;box-shadow:#3c40434d 0 1px 2px,#3c404326 0 1px 3px 1px}}
.selector .selector-left-side[data-v-b2c10319]{display:flex;margin-right:30px}
@media screen and (max-width:500px){.selector .selector-left-side[data-v-b2c10319]{position:absolute;height:100%;left:0}}
.selector .selector-item-wrapper[data-v-b2c10319]{padding-right:10px;border-right:1px solid rgba(0,0,0,.1);display:block}
@media screen and (max-width:500px){.selector .selector-item-wrapper[data-v-b2c10319]{padding-left:20px;background-color:#f2f2f2}.dark-layout .selector .selector-item-wrapper[data-v-b2c10319]{background-color:#5e5f61}}
.selector .selector-right-side[data-v-b2c10319]{flex:1}
.selector .expend-left[data-v-b2c10319]{margin-top:60px;height:100px;line-height:100px;padding:0 5px;background-color:#0000ff0d;align-self:stretch;border-bottom-right-radius:8px;border-top-right-radius:8px;cursor:pointer;display:none}
@media screen and (max-width:500px){.selector .expend-left[data-v-b2c10319]{display:block}}
.selector .select-item[data-v-b2c10319]{display:block;padding:10px 0;margin-right:30px;word-break:keep-all;font-size:1.1rem;cursor:pointer;border-bottom:1px solid transparent}
@media screen and (max-width:500px){.selector .select-item[data-v-b2c10319]{padding:5px 0;margin-right:15px}}
.selector .select-item[data-v-b2c10319]:hover{color:#2b5b38}
.selector .selected[data-v-b2c10319]{color:#2ea44f}
.selector .hr[data-v-b2c10319]{border-top:1px solid #080845}
.fade-enter-active[data-v-b2c10319],.fade-leave-active[data-v-b2c10319]{transition:opacity .5s}
.fade-enter[data-v-b2c10319],.fade-leave-to[data-v-b2c10319]{opacity:0}
#user-setting-panel .contact-form .pure-button{background-color:#d9d9d9}
#user-setting-panel .grecaptcha-badge{visibility:hidden}
#user-setting-panel .pure-form legend{border-bottom:none}
#login-panel legend[data-v-32bfd903]{font-weight:700;font-size:1.4rem}
#login-panel label[data-v-32bfd903]{margin:5px 0}
#login-panel input[data-v-32bfd903]{width:100%;margin:10px 0}
#login-panel .login-btn-group[data-v-32bfd903]{display:flex;align-items:center;justify-content:space-between}`,Ze=`/*!
Pure v3.0.0
Copyright 2013 Yahoo!
Licensed under the BSD License.
https://github.com/pure-css/pure/blob/master/LICENSE
*/
/*!
normalize.css v | MIT License | https://necolas.github.io/normalize.css/
Copyright (c) Nicolas Gallagher and Jonathan Neal
*/
/*! normalize.css v8.0.1 | MIT License | github.com/necolas/normalize.css */html{line-height:1.15;-webkit-text-size-adjust:100%}body{margin:0}main{display:block}h1{font-size:2em;margin:.67em 0}hr{box-sizing:content-box;height:0;overflow:visible}pre{font-family:monospace,monospace;font-size:1em}a{background-color:transparent}abbr[title]{border-bottom:none;text-decoration:underline;-webkit-text-decoration:underline dotted;text-decoration:underline dotted}b,strong{font-weight:bolder}code,kbd,samp{font-family:monospace,monospace;font-size:1em}small{font-size:80%}sub,sup{font-size:75%;line-height:0;position:relative;vertical-align:baseline}sub{bottom:-.25em}sup{top:-.5em}img{border-style:none}button,input,optgroup,select,textarea{font-family:inherit;font-size:100%;line-height:1.15;margin:0}button,input{overflow:visible}button,select{text-transform:none}[type=button],[type=reset],[type=submit],button{-webkit-appearance:button}[type=button]::-moz-focus-inner,[type=reset]::-moz-focus-inner,[type=submit]::-moz-focus-inner,button::-moz-focus-inner{border-style:none;padding:0}[type=button]:-moz-focusring,[type=reset]:-moz-focusring,[type=submit]:-moz-focusring,button:-moz-focusring{outline:1px dotted ButtonText}fieldset{padding:.35em .75em .625em}legend{box-sizing:border-box;color:inherit;display:table;max-width:100%;padding:0;white-space:normal}progress{vertical-align:baseline}textarea{overflow:auto}[type=checkbox],[type=radio]{box-sizing:border-box;padding:0}[type=number]::-webkit-inner-spin-button,[type=number]::-webkit-outer-spin-button{height:auto}[type=search]{-webkit-appearance:textfield;outline-offset:-2px}[type=search]::-webkit-search-decoration{-webkit-appearance:none}::-webkit-file-upload-button{-webkit-appearance:button;font:inherit}details{display:block}summary{display:list-item}template{display:none}[hidden]{display:none}html{font-family:sans-serif}.hidden,[hidden]{display:none!important}.pure-img{max-width:100%;height:auto;display:block}.pure-g{display:flex;flex-flow:row wrap;align-content:flex-start}.pure-u{display:inline-block;vertical-align:top}.pure-u-1,.pure-u-1-1,.pure-u-1-12,.pure-u-1-2,.pure-u-1-24,.pure-u-1-3,.pure-u-1-4,.pure-u-1-5,.pure-u-1-6,.pure-u-1-8,.pure-u-10-24,.pure-u-11-12,.pure-u-11-24,.pure-u-12-24,.pure-u-13-24,.pure-u-14-24,.pure-u-15-24,.pure-u-16-24,.pure-u-17-24,.pure-u-18-24,.pure-u-19-24,.pure-u-2-24,.pure-u-2-3,.pure-u-2-5,.pure-u-20-24,.pure-u-21-24,.pure-u-22-24,.pure-u-23-24,.pure-u-24-24,.pure-u-3-24,.pure-u-3-4,.pure-u-3-5,.pure-u-3-8,.pure-u-4-24,.pure-u-4-5,.pure-u-5-12,.pure-u-5-24,.pure-u-5-5,.pure-u-5-6,.pure-u-5-8,.pure-u-6-24,.pure-u-7-12,.pure-u-7-24,.pure-u-7-8,.pure-u-8-24,.pure-u-9-24{display:inline-block;letter-spacing:normal;word-spacing:normal;vertical-align:top;text-rendering:auto}.pure-u-1-24{width:4.1667%}.pure-u-1-12,.pure-u-2-24{width:8.3333%}.pure-u-1-8,.pure-u-3-24{width:12.5%}.pure-u-1-6,.pure-u-4-24{width:16.6667%}.pure-u-1-5{width:20%}.pure-u-5-24{width:20.8333%}.pure-u-1-4,.pure-u-6-24{width:25%}.pure-u-7-24{width:29.1667%}.pure-u-1-3,.pure-u-8-24{width:33.3333%}.pure-u-3-8,.pure-u-9-24{width:37.5%}.pure-u-2-5{width:40%}.pure-u-10-24,.pure-u-5-12{width:41.6667%}.pure-u-11-24{width:45.8333%}.pure-u-1-2,.pure-u-12-24{width:50%}.pure-u-13-24{width:54.1667%}.pure-u-14-24,.pure-u-7-12{width:58.3333%}.pure-u-3-5{width:60%}.pure-u-15-24,.pure-u-5-8{width:62.5%}.pure-u-16-24,.pure-u-2-3{width:66.6667%}.pure-u-17-24{width:70.8333%}.pure-u-18-24,.pure-u-3-4{width:75%}.pure-u-19-24{width:79.1667%}.pure-u-4-5{width:80%}.pure-u-20-24,.pure-u-5-6{width:83.3333%}.pure-u-21-24,.pure-u-7-8{width:87.5%}.pure-u-11-12,.pure-u-22-24{width:91.6667%}.pure-u-23-24{width:95.8333%}.pure-u-1,.pure-u-1-1,.pure-u-24-24,.pure-u-5-5{width:100%}.pure-button{display:inline-block;line-height:normal;white-space:nowrap;vertical-align:middle;text-align:center;cursor:pointer;-webkit-user-drag:none;-webkit-user-select:none;user-select:none;box-sizing:border-box}.pure-button::-moz-focus-inner{padding:0;border:0}.pure-button-group{letter-spacing:-.31em;text-rendering:optimizespeed}.opera-only :-o-prefocus,.pure-button-group{word-spacing:-0.43em}.pure-button-group .pure-button{letter-spacing:normal;word-spacing:normal;vertical-align:top;text-rendering:auto}.pure-button{font-family:inherit;font-size:100%;padding:.5em 1em;color:rgba(0,0,0,.8);border:none transparent;background-color:#e6e6e6;text-decoration:none;border-radius:2px}.pure-button-hover,.pure-button:focus,.pure-button:hover{background-image:linear-gradient(transparent,rgba(0,0,0,.05) 40%,rgba(0,0,0,.1))}.pure-button:focus{outline:0}.pure-button-active,.pure-button:active{box-shadow:0 0 0 1px rgba(0,0,0,.15) inset,0 0 6px rgba(0,0,0,.2) inset;border-color:#000}.pure-button-disabled,.pure-button-disabled:active,.pure-button-disabled:focus,.pure-button-disabled:hover,.pure-button[disabled]{border:none;background-image:none;opacity:.4;cursor:not-allowed;box-shadow:none;pointer-events:none}.pure-button-hidden{display:none}.pure-button-primary,.pure-button-selected,a.pure-button-primary,a.pure-button-selected{background-color:#0078e7;color:#fff}.pure-button-group .pure-button{margin:0;border-radius:0;border-right:1px solid rgba(0,0,0,.2)}.pure-button-group .pure-button:first-child{border-top-left-radius:2px;border-bottom-left-radius:2px}.pure-button-group .pure-button:last-child{border-top-right-radius:2px;border-bottom-right-radius:2px;border-right:none}.pure-form input[type=color],.pure-form input[type=date],.pure-form input[type=datetime-local],.pure-form input[type=datetime],.pure-form input[type=email],.pure-form input[type=month],.pure-form input[type=number],.pure-form input[type=password],.pure-form input[type=search],.pure-form input[type=tel],.pure-form input[type=text],.pure-form input[type=time],.pure-form input[type=url],.pure-form input[type=week],.pure-form select,.pure-form textarea{padding:.5em .6em;display:inline-block;border:1px solid #ccc;box-shadow:inset 0 1px 3px #ddd;border-radius:4px;vertical-align:middle;box-sizing:border-box}.pure-form input:not([type]){padding:.5em .6em;display:inline-block;border:1px solid #ccc;box-shadow:inset 0 1px 3px #ddd;border-radius:4px;box-sizing:border-box}.pure-form input[type=color]{padding:.2em .5em}.pure-form input[type=color]:focus,.pure-form input[type=date]:focus,.pure-form input[type=datetime-local]:focus,.pure-form input[type=datetime]:focus,.pure-form input[type=email]:focus,.pure-form input[type=month]:focus,.pure-form input[type=number]:focus,.pure-form input[type=password]:focus,.pure-form input[type=search]:focus,.pure-form input[type=tel]:focus,.pure-form input[type=text]:focus,.pure-form input[type=time]:focus,.pure-form input[type=url]:focus,.pure-form input[type=week]:focus,.pure-form select:focus,.pure-form textarea:focus{outline:0;border-color:#2ea44f}.pure-form input:not([type]):focus{outline:0;border-color:#2ea44f}.pure-form input[type=checkbox]:focus,.pure-form input[type=file]:focus,.pure-form input[type=radio]:focus{outline:thin solid #2ea44f;outline:1px auto #2ea44f}.pure-form .pure-checkbox,.pure-form .pure-radio{margin:.5em 0;display:block}.pure-form input[type=color][disabled],.pure-form input[type=date][disabled],.pure-form input[type=datetime-local][disabled],.pure-form input[type=datetime][disabled],.pure-form input[type=email][disabled],.pure-form input[type=month][disabled],.pure-form input[type=number][disabled],.pure-form input[type=password][disabled],.pure-form input[type=search][disabled],.pure-form input[type=tel][disabled],.pure-form input[type=text][disabled],.pure-form input[type=time][disabled],.pure-form input[type=url][disabled],.pure-form input[type=week][disabled],.pure-form select[disabled],.pure-form textarea[disabled]{cursor:not-allowed;background-color:#eaeded;color:#cad2d3}.pure-form input:not([type])[disabled]{cursor:not-allowed;background-color:#eaeded;color:#cad2d3}.pure-form input[readonly],.pure-form select[readonly],.pure-form textarea[readonly]{background-color:#eee;color:#777;border-color:#ccc}.pure-form input:focus:invalid,.pure-form select:focus:invalid,.pure-form textarea:focus:invalid{color:#b94a48;border-color:#e9322d}.pure-form input[type=checkbox]:focus:invalid:focus,.pure-form input[type=file]:focus:invalid:focus,.pure-form input[type=radio]:focus:invalid:focus{outline-color:#e9322d}.pure-form select{height:2.25em;border:1px solid #ccc;background-color:#fff}.pure-form select[multiple]{height:auto}.pure-form label{margin:.5em 0 .2em}.pure-form fieldset{margin:0;padding:.35em 0 .75em;border:0}.pure-form legend{display:block;width:100%;padding:.3em 0;margin-bottom:.3em;color:#333;border-bottom:1px solid #e5e5e5}.pure-form-stacked input[type=color],.pure-form-stacked input[type=date],.pure-form-stacked input[type=datetime-local],.pure-form-stacked input[type=datetime],.pure-form-stacked input[type=email],.pure-form-stacked input[type=file],.pure-form-stacked input[type=month],.pure-form-stacked input[type=number],.pure-form-stacked input[type=password],.pure-form-stacked input[type=search],.pure-form-stacked input[type=tel],.pure-form-stacked input[type=text],.pure-form-stacked input[type=time],.pure-form-stacked input[type=url],.pure-form-stacked input[type=week],.pure-form-stacked label,.pure-form-stacked select,.pure-form-stacked textarea{display:block;margin:.25em 0}.pure-form-stacked input:not([type]){display:block;margin:.25em 0}.pure-form-aligned input,.pure-form-aligned select,.pure-form-aligned textarea,.pure-form-message-inline{display:inline-block;vertical-align:middle}.pure-form-aligned textarea{vertical-align:top}.pure-form-aligned .pure-control-group{margin-bottom:.5em}.pure-form-aligned .pure-control-group label{text-align:right;display:inline-block;vertical-align:middle;width:10em;margin:0 1em 0 0}.pure-form-aligned .pure-controls{margin:1.5em 0 0 11em}.pure-form .pure-input-rounded,.pure-form input.pure-input-rounded{border-radius:2em;padding:.5em 1em}.pure-form .pure-group fieldset{margin-bottom:10px}.pure-form .pure-group input,.pure-form .pure-group textarea{display:block;padding:10px;margin:0 0 -1px;border-radius:0;position:relative;top:-1px}.pure-form .pure-group input:focus,.pure-form .pure-group textarea:focus{z-index:3}.pure-form .pure-group input:first-child,.pure-form .pure-group textarea:first-child{top:1px;border-radius:4px 4px 0 0;margin:0}.pure-form .pure-group input:first-child:last-child,.pure-form .pure-group textarea:first-child:last-child{top:1px;border-radius:4px;margin:0}.pure-form .pure-group input:last-child,.pure-form .pure-group textarea:last-child{top:-2px;border-radius:0 0 4px 4px;margin:0}.pure-form .pure-group button{margin:.35em 0}.pure-form .pure-input-1{width:100%}.pure-form .pure-input-3-4{width:75%}.pure-form .pure-input-2-3{width:66%}.pure-form .pure-input-1-2{width:50%}.pure-form .pure-input-1-3{width:33%}.pure-form .pure-input-1-4{width:25%}.pure-form-message-inline{display:inline-block;padding-left:.3em;color:#666;vertical-align:middle;font-size:.875em}.pure-form-message{display:block;color:#666;font-size:.875em}@media only screen and (max-width :480px){.pure-form button[type=submit]{margin:.7em 0 0}.pure-form input:not([type]),.pure-form input[type=color],.pure-form input[type=date],.pure-form input[type=datetime-local],.pure-form input[type=datetime],.pure-form input[type=email],.pure-form input[type=month],.pure-form input[type=number],.pure-form input[type=password],.pure-form input[type=search],.pure-form input[type=tel],.pure-form input[type=text],.pure-form input[type=time],.pure-form input[type=url],.pure-form input[type=week],.pure-form label{margin-bottom:.3em;display:block}.pure-group input:not([type]),.pure-group input[type=color],.pure-group input[type=date],.pure-group input[type=datetime-local],.pure-group input[type=datetime],.pure-group input[type=email],.pure-group input[type=month],.pure-group input[type=number],.pure-group input[type=password],.pure-group input[type=search],.pure-group input[type=tel],.pure-group input[type=text],.pure-group input[type=time],.pure-group input[type=url],.pure-group input[type=week]{margin-bottom:0}.pure-form-aligned .pure-control-group label{margin-bottom:.3em;text-align:left;display:block;width:100%}.pure-form-aligned .pure-controls{margin:1.5em 0 0 0}.pure-form-message,.pure-form-message-inline{display:block;font-size:.75em;padding:.2em 0 .8em}}.pure-menu{box-sizing:border-box}.pure-menu-fixed{position:fixed;left:0;top:0;z-index:3}.pure-menu-item,.pure-menu-list{position:relative}.pure-menu-list{list-style:none;margin:0;padding:0}.pure-menu-item{padding:0;margin:0;height:100%}.pure-menu-heading,.pure-menu-link{display:block;text-decoration:none;white-space:nowrap}.pure-menu-horizontal{width:100%;white-space:nowrap}.pure-menu-horizontal .pure-menu-list{display:inline-block}.pure-menu-horizontal .pure-menu-heading,.pure-menu-horizontal .pure-menu-item,.pure-menu-horizontal .pure-menu-separator{display:inline-block;vertical-align:middle}.pure-menu-item .pure-menu-item{display:block}.pure-menu-children{display:none;position:absolute;left:100%;top:0;margin:0;padding:0;z-index:3}.pure-menu-horizontal .pure-menu-children{left:0;top:auto;width:inherit}.pure-menu-active>.pure-menu-children,.pure-menu-allow-hover:hover>.pure-menu-children{display:block;position:absolute}.pure-menu-has-children>.pure-menu-link:after{padding-left:.5em;content:"\\25B8";font-size:small}.pure-menu-horizontal .pure-menu-has-children>.pure-menu-link:after{content:"\\25BE"}.pure-menu-scrollable{overflow-y:scroll;overflow-x:hidden}.pure-menu-scrollable .pure-menu-list{display:block}.pure-menu-horizontal.pure-menu-scrollable .pure-menu-list{display:inline-block}.pure-menu-horizontal.pure-menu-scrollable{white-space:nowrap;overflow-y:hidden;overflow-x:auto;padding:.5em 0}.pure-menu-horizontal .pure-menu-children .pure-menu-separator,.pure-menu-separator{background-color:#ccc;height:1px;margin:.3em 0}.pure-menu-horizontal .pure-menu-separator{width:1px;height:1.3em;margin:0 .3em}.pure-menu-horizontal .pure-menu-children .pure-menu-separator{display:block;width:auto}.pure-menu-heading{text-transform:uppercase;color:#565d64}.pure-menu-link{color:#777}.pure-menu-children{background-color:#fff}.pure-menu-heading,.pure-menu-link{padding:.5em 1em}.pure-menu-disabled{opacity:.5}.pure-menu-disabled .pure-menu-link:hover{background-color:transparent;cursor:default}.pure-menu-active>.pure-menu-link,.pure-menu-link:focus,.pure-menu-link:hover{background-color:#eee}.pure-menu-selected>.pure-menu-link,.pure-menu-selected>.pure-menu-link:visited{color:#000}.pure-table{border-collapse:collapse;border-spacing:0;empty-cells:show;border:1px solid #cbcbcb}.pure-table caption{color:#000;font:italic 85%/1 arial,sans-serif;padding:1em 0;text-align:center}.pure-table td,.pure-table th{border-left:1px solid #cbcbcb;border-width:0 0 0 1px;font-size:inherit;margin:0;overflow:visible;padding:.5em 1em}.pure-table thead{background-color:#e0e0e0;color:#000;text-align:left;vertical-align:bottom}.pure-table td{background-color:transparent}.pure-table-odd td{background-color:#f2f2f2}.pure-table-striped tr:nth-child(2n-1) td{background-color:#f2f2f2}.pure-table-bordered td{border-bottom:1px solid #cbcbcb}.pure-table-bordered tbody>tr:last-child>td{border-bottom-width:0}.pure-table-horizontal td,.pure-table-horizontal th{border-width:0 0 1px 0;border-bottom:1px solid #cbcbcb}.pure-table-horizontal tbody>tr:last-child>td{border-bottom-width:0}`,Y='<svg aria-hidden="true" data-nsk style="position:absolute;width:0;height:0;overflow:hidden"><symbol id="nsk-search" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M21 38c9.389 0 17-7.611 17-17S30.389 4 21 4 4 11.611 4 21s7.611 17 17 17Z" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M26.657 14.343A7.975 7.975 0 0 0 21 12a7.975 7.975 0 0 0-5.657 2.343m17.879 18.879 8.485 8.485" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-sun-one" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M24 37c7.18 0 13-5.82 13-13s-5.82-13-13-13-13 5.82-13 13 5.82 13 13 13Z" data-follow-stroke="currentColor"></path><path fill="currentColor" d="M24 6a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm14.5 6a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm6 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-6 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM24 47a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM9.5 41a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-6-14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm6-14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" data-follow-fill="currentColor"></path></symbol><symbol id="nsk-moon" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M28.053 4.41c-5.47 1.427-9.508 6.4-9.508 12.317 0 7.03 5.699 12.727 12.728 12.727 5.916 0 10.89-4.037 12.316-9.507A20.05 20.05 0 0 1 44 24c0 11.046-8.954 20-20 20S4 35.046 4 24 12.954 4 24 4c1.389 0 2.744.141 4.053.41Z" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-hamburger-button-6d5mjlk8" viewBox="0 0 48 48" fill="none"><path data-follow-stroke="#fff" d="M7.95 11.95h32m-32 12h32m-32 12h32" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"></path></symbol><symbol id="nsk-user" viewBox="0 0 48 48" fill="none"><circle stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" r="8" cy="12" cx="24" data-follow-stroke="currentColor"></circle><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M42 44c0-9.941-8.059-18-18-18S6 34.059 6 44" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-eyes" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M24 41c9.941 0 18-8.322 18-14 0-5.678-8.059-14-18-14S6 21.328 6 27c0 5.672 8.059 14 18 14Z" clip-rule="evenodd" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M24 33a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z" data-follow-stroke="currentColor"></path><path stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m13.264 11.266 2.594 3.62m19.767-3.176-2.595 3.62M24.009 7v6" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-comments" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M33 38H22v-8h14v-8h8v16h-5l-3 3-3-3Z" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M4 6h32v24H17l-4 4-4-4H4V6Z" data-follow-stroke="currentColor"></path><path stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M12 22h6m-6-8h12" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-lightning" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M19 4h18L26 18h15L17 44l5-19H8L19 4Z" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-pin" viewBox="0 0 48 48" fill="none"><g clip-path="url(#92bc0__a)"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M10.696 17.504c2.639-2.638 5.774-2.565 9.182-.696L32.62 9.745l-.721-4.958L43.213 16.1l-4.947-.71-7.074 12.73c1.783 3.638 1.942 6.544-.697 9.182l-7.778-7.778L6.443 41.556l11.995-16.31-7.742-7.742Z" data-follow-stroke="currentColor"></path></g><defs><clipPath id="92bc0__a"><path fill="currentColor" d="M0 0h48v48H0z" data-follow-fill="currentColor"></path></clipPath></defs></symbol><symbol id="nsk-all-application-73gj9dff" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M18 6H8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2Zm0 22H8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V30a2 2 0 0 0-2-2ZM40 6H30a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2Zm0 22H30a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V30a2 2 0 0 0-2-2Z" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-tea" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M11 18.167c0-.092.075-.167.167-.167h23.666c.092 0 .167.075.167.167V30c0 6.627-5.373 12-12 12s-12-5.373-12-12V18.167Z" data-follow-stroke="currentColor"></path><path stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M35 30a6 6 0 0 0 0-12" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M11 8v3m24-3v3M23 5v6" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-formula" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m40 9-3-3H8l18 18L8 42h29l3-3" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-receiver" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M9.858 38.142c7.81 7.81 20.474 7.81 28.284 0L9.858 9.858c-7.81 7.81-7.81 20.474 0 28.284ZM33.9 33.9l5.27-21.986M24 24l13.172-13.172M14.1 14.1l21.986-5.27M44 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-dashboard-one" viewBox="0 0 49 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M24.778 7c-11.046 0-20 8.954-20 20 0 5.23 1.713 10.436 5 14h30c3.286-3.564 5-8.77 5-14 0-11.046-8.954-20-20-20Z" data-follow-stroke="currentColor"></path><circle stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" r="4" cy="30" cx="24.778" data-follow-stroke="currentColor"></circle><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M24.778 20v6m0-14v2m-15 14h2m2-10 1.414 1.414M37.778 28h2m-5-8.586L36.192 18" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-pic-one" viewBox="0 0 48 48" fill="none"><circle stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" r="20" cy="24" cx="24" data-follow-stroke="currentColor"></circle><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m9 37 8-9 16 13" data-follow-stroke="currentColor"></path><circle stroke-width="4" stroke="currentColor" r="4" cy="17" cx="18" data-follow-stroke="currentColor"></circle><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m24 33 8-10 10 8" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-announcement" viewBox="0 0 48 48" fill="none"><rect stroke-linejoin="round" stroke-width="4" stroke="currentColor" rx="2" height="26" width="40" y="15" x="4" data-follow-stroke="currentColor"></rect><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m24 7-8 8h16l-8-8ZM12 24h18m-18 8h8" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-school" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M4 33a2 2 0 0 1 2-2h6v-7l12-8 12 8v7h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4V33Z" data-follow-stroke="currentColor"></path><path stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M24 6v10" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M36 12V6s-1.5 3-6 0-6 0-6 0v6s1.5-3 6 0 6 0 6 0Zm-8 32V31h-8v13m-2 0h12" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-rocket-one" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m20.906 6.063 1.43-.954a3 3 0 0 1 3.328 0l1.43.954A20 20 0 0 1 36 22.703V33H12V22.704a20 20 0 0 1 8.906-16.641Z" data-follow-stroke="currentColor"></path><circle stroke-width="4" stroke="currentColor" r="6" cy="20" cx="24" data-follow-stroke="currentColor"></circle><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m12 22-6 6.217V33h36v-4.783L36 22M24 38v6m-8-4v2m16-2v2" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-diamonds" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M12 8h24l8 10-20 24L4 18l8-10ZM4 18h40M24 42l-8-24m8 24 8-24" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m8 13-4 5 20 24 20-24-4-5" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-balance-two" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m16 22-6-10-6 10" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M10 28a6 6 0 0 0 6-6H4a6 6 0 0 0 6 6Z" clip-rule="evenodd" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m44 22-6-10-6 10" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M38 28a6 6 0 0 0 6-6H32a6 6 0 0 0 6 6Z" clip-rule="evenodd" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M24 6v36M10 12h28m-28 0h28m0 30H10" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-optimize" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m19 8 9 8 10.032-5.89L33 21l9 8-12-1-4.5 10L23 27l-12-1 10.508-6.35L19 8Z" data-follow-stroke="currentColor"></path><path stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M8 42.02 23 27" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-key" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M22.868 24.298a9.865 9.865 0 0 1 2.63 9.588 9.926 9.926 0 0 1-7.066 7.028 9.988 9.988 0 0 1-9.638-2.615 9.863 9.863 0 0 1 .121-13.878c3.839-3.82 10.046-3.873 13.951-.121l.002-.002Z" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M23 24 40 7" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="m30.305 16.9 5.429 5.4 6.333-6.3-5.428-5.4-6.334 6.3Z" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-cooperative-handshake" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m24 40 12-12-4 4-4 4-4 4Zm0 0L4 20 16 8l8 8" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M17 23 32 8l12 12-8 8-8-8-6 6-5-3Zm0 0 7-7m4 20-3-3m7-1-3-3" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-link" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M24.707 9.565 9.858 24.415a9 9 0 0 0 0 12.727v0a9 9 0 0 0 12.728 0l17.678-17.677a6 6 0 0 0 0-8.486v0a6 6 0 0 0-8.486 0L14.101 28.657a3 3 0 0 0 0 4.243v0a3 3 0 0 0 4.242 0l14.85-14.85" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-good-one" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m35.911 41.544 5.37-19A2 2 0 0 0 39.356 20H27.875a1.094 1.094 0 0 1-1.066-1.34l.5-2.164c.458-1.985.605-4.03.436-6.06l-.092-1.103A5.02 5.02 0 0 0 26.2 6.2 4.096 4.096 0 0 0 23.304 5h-.24c-.657 0-1.262.356-1.58.93l-2.659 4.785a12.962 12.962 0 0 1-5.124 5.085l-6.659 3.63A2 2 0 0 0 6 21.188V41a2 2 0 0 0 2 2h25.987a2 2 0 0 0 1.924-1.456Z" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-chicken-leg" viewBox="0 0 48 48" fill="none"><g clip-path="url(#8f523__a)"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M33.375 33.874c4.242-4.242 1.414-18.384-4.95-24.748-2.828-2.829-10.96-8.84-19.799 0-8.839 8.838-2.828 16.97 0 19.799 6.364 6.364 20.506 9.192 24.749 4.95Z" data-follow-stroke="currentColor"></path><path stroke-width="4" stroke="currentColor" d="m41 41-7-7" data-follow-stroke="currentColor"></path><circle fill="currentColor" transform="rotate(135 42.193 40.071)" r="2.5" cy="40.071" cx="42.193" data-follow-fill="currentColor"></circle><circle fill="currentColor" transform="rotate(135 40.072 42.192)" r="2.5" cy="42.192" cx="40.072" data-follow-fill="currentColor"></circle><circle fill="currentColor" r="2" cy="18" cx="17" data-follow-fill="currentColor"></circle><circle fill="currentColor" r="2" cy="21" cx="12" data-follow-fill="currentColor"></circle><circle fill="currentColor" r="2" cy="24" cx="17" data-follow-fill="currentColor"></circle></g><defs><clipPath id="8f523__a"><path fill="currentColor" d="M0 0h48v48H0z" data-follow-fill="currentColor"></path></clipPath></defs></symbol><symbol id="nsk-bad-one" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m35.911 6.456 5.37 19A2 2 0 0 1 39.356 28H27.875c-.704 0-1.224.654-1.066 1.34l.5 2.164c.458 1.985.605 4.03.436 6.06l-.092 1.103A5.02 5.02 0 0 1 26.2 41.8a4.096 4.096 0 0 1-2.896 1.2h-.24a1.809 1.809 0 0 1-1.58-.93l-2.659-4.785a12.962 12.962 0 0 0-5.124-5.084l-6.659-3.633A2 2 0 0 1 6 26.814V7a2 2 0 0 1 2-2h25.987a2 2 0 0 1 1.924 1.456Z" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-star-6negdgdk" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="m23.999 5-6.113 12.478L4 19.49l10.059 9.834L11.654 43 24 36.42 36.345 43 33.96 29.325 44 19.491l-13.809-2.013L24 5Z" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-up" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m13 30 12-12 12 12" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-down" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M36 18 24 30 12 18" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-stopwatch-start" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M24 44c9.389 0 17-7.611 17-17s-7.611-17-17-17S7 17.611 7 27s7.611 17 17 17Z" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M18 4h12m-6 15v8m8 0h-8m0-23v4" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-level" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M24 42 4 18.5 9.695 6h28.61L44 18.5 24 42Z" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m32 18-8 9-8-9" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-edit" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M7 42h36" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M11 26.72V34h7.317L39 13.308 31.695 6 11 26.72Z" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-comments-6ncdh3ka" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M33 38H22v-8h14v-8h8v16h-5l-3 3-3-3Z" data-follow-stroke="currentColor"></path><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M4 6h32v24H17l-4 4-4-4H4V6Z" data-follow-stroke="currentColor"></path><path stroke-linecap="round" stroke-width="4" stroke="currentColor" d="M12 22h6m-6-8h12" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-back" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-width="4" stroke="currentColor" d="M44 40.836c-4.893-5.973-9.238-9.362-13.036-10.168-3.797-.805-7.412-.927-10.846-.365V41L4 23.545 20.118 7v10.167c6.349.05 11.746 2.328 16.192 6.833 4.445 4.505 7.009 10.117 7.69 16.836Z" clip-rule="evenodd" data-follow-stroke="currentColor"></path></symbol><symbol id="nsk-close" viewBox="0 0 48 48" fill="none"><path stroke-linejoin="round" stroke-linecap="round" stroke-width="4" stroke="currentColor" d="m8 8 32 32M8 40 40 8" data-follow-stroke="currentColor"></path></symbol></svg>',Ue=`body.nsk-live #root{display:none!important}body.nsk-live .iconpark-icon{display:inline-block}body.nsk-live .site-title img,body.nsk-live .logo-link img{display:inline-block;vertical-align:middle}body.nsk-live .post-content img{display:inline}body.nsk-live #nsk-body-left .post-list .post-list-item>a{flex:0 0 40px;width:40px}body.nsk-live #nsk-body-left .post-list .post-list-item .post-list-content{flex:1 1 0;min-width:0}body.nsk-live .avatar-normal{object-fit:cover;background-color:var(--bg-sub-color)}body.nsk-live .avatar{object-fit:cover}body.nsk-live{min-height:100vh}.topic-carousel-item{display:none!important}.topic-carousel-item.is-active{display:flex!important}.topic-carousel-wrapper{position:relative}.topic-carousel-item .post-info{white-space:nowrap}.topic-carousel-item .post-list-content{white-space:nowrap;padding-right:5px}.topic-carousel-panel{position:relative;overflow:hidden;min-height:52px}.topic-carousel-item{border-bottom:0!important;padding-bottom:0!important;position:absolute!important;top:0;left:0;width:100%;box-sizing:border-box}.carousel-mask{min-height:52px;position:absolute;top:0;right:0;width:20px;background:linear-gradient(to right,transparent,var(--bg-main-color) 50%,var(--bg-main-color))}.topic-carousel-index-wrapper{display:flex;padding:0 0 8px;justify-content:center;align-items:center;border-bottom:1px solid rgba(0,0,0,.05)}.topic-carousel-index-item{width:6px;height:6px;border-radius:50%;margin:0 6px;display:block;background-color:#0000001a;cursor:pointer;visibility:hidden}.topic-carousel-wrapper:hover .topic-carousel-index-item{visibility:visible}.current-carousel-index-item{background-color:#0003}.dark-layout .topic-carousel-index-item{background-color:#ffffff1a}.dark-layout .current-carousel-index-item{background-color:#fff3}.comment-menu{display:flex;justify-content:flex-end;align-items:center}.comment-menu .menu-item{color:#999;margin-right:15px;cursor:pointer}.comment-menu .menu-item>svg,.comment-menu .menu-item>span{vertical-align:middle}.comment-menu .menu-item:hover{color:#333}.comment-menu .menu-item.clicked{color:#e70606}.comment-menu .menu-item .iconpark-icon{margin-right:5px}.dark-layout .comment-menu .menu-item:hover{color:#ccc!important}.nsk-reply-form{margin-top:16px;padding:10px}.nsk-reply-form textarea{width:100%;box-sizing:border-box;min-height:96px;font-size:13px;line-height:1.5}.nsk-reply-form .nsk-reply-actions{margin-top:8px;text-align:right}.nsk-empty{padding:24px;text-align:center;color:#888}.nsk-error{padding:20px;color:#b3261e}.global-mask{width:100%;height:150%;top:0;left:0;background-color:#00000026;position:fixed;z-index:100;opacity:0;transition:opacity .2s ease}.global-mask.is-open{opacity:1}#left-slide-panel{background-color:#4a7a6e;width:65%;min-width:100px;height:100%;height:100dvh;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;order:9999;top:0;left:-100%;position:fixed;transition:all .5s;z-index:101}html.nsk-drawer-open,body.nsk-drawer-open{overflow:hidden!important;overscroll-behavior:none}#left-slide-panel .user-card-container{padding:12px 5px 5px;background-color:var(--bg-main-color)}#left-slide-panel .welcome-new{border-radius:1px;color:#888;padding:6px 10px 14px;margin:0 0 10px;box-shadow:0 0 2px #999}#left-slide-panel .welcome-new h4{margin:0 0 6px;color:var(--text-color)}.category-mobile{padding-top:30px}.category-mobile h2,.category-mobile p{color:#eee;margin:0 18px;padding:5px 0 5px 18px;font-size:1rem;border-bottom:1px dashed rgba(255,255,255,.15)}.category-mobile h2{padding-left:9px}.category-mobile h2 *{vertical-align:middle}.category-mobile a.selected p{background-color:#0003}.category-mobile .iconpark-icon{color:#eee;margin-right:5px;width:1rem;height:1rem}.category-mobile p *{vertical-align:middle}@media(prefers-reduced-motion:reduce){#left-slide-panel{transition:none!important}}@media screen and (max-width:500px){#search-site2.nsk-mobile-search{position:fixed;left:0;right:0;top:0;z-index:50;height:36px;width:100%;margin:0;padding:6px 34px 6px 10px;box-sizing:border-box;font-size:14px}.nsk-mobile-search-form{position:fixed;left:0;right:0;top:0;z-index:49;max-width:none;margin:0;padding:4px;background:var(--bg-main-color)}}#login-panel legend{font-weight:700;font-size:1.4rem}#login-panel label{margin:5px 0}#login-panel input{width:100%;margin:10px 0}#login-panel .login-btn-group{display:flex;align-items:center;justify-content:space-between}#register{background:#fff;padding:30px;margin-top:30px;box-shadow:0 0 10px #0000001a}#register h1{color:#2ea44f;margin-bottom:15px}#register [for=password-reinput]{margin:4px 0;display:inline-block;color:#555}#register>form{margin:0 20px}#register>form>fieldset input[type=email],#register>form>fieldset input[type=text],#register>form>fieldset input[type=password]{width:100%}#register>form>fieldset>legend{font-weight:700;font-size:1.1rem;margin-top:10px}.dark-layout #register{background:var(--bg-main-color)}.dark-layout #register [for=password-reinput]{color:#999}.nsk-form-error{color:#c51515;margin:6px 0;font-size:12px}.md-editor{margin:30px 8px;border-radius:5px;box-shadow:0 0 3px #0000004d;background-color:var(--bg-sub-color);color:var(--text-color);overflow:hidden}.md-editor .tab-select{display:flex;align-items:center;padding:0 1.5rem;color:#777;background-color:#f8f8f8;font-size:14px;line-height:30px;height:30px}.dark-layout .md-editor .tab-select{background-color:var(--bg-sub-color);color:#aaa}.md-editor .mde-toolbar{height:28px;border-top:1px solid rgba(0,0,0,.1);padding:0 10px}.md-editor .content-area{min-height:250px;border-top:1px solid rgba(0,0,0,.1);border-bottom:1px solid rgba(0,0,0,.1)}.md-editor .content-area #markdown-input{border:none;width:100%;height:250px;box-sizing:border-box;resize:none;line-height:1.5;padding:.5rem;font-size:14px;background:transparent;color:inherit}.md-editor .content-area #markdown-input:hover{outline:#b4cdb9 1px solid}.md-editor .topic-select{display:flex;justify-content:space-between;align-items:center;padding:0 1.5rem;font-size:14px;line-height:30px;height:30px}.md-editor .topic-select .submit{padding:0 1rem;font-size:14px;line-height:25px;height:25px;border-radius:4px}.head-container{box-shadow:#0000001a 0 4px 6px -1px,#0000000f 0 2px 4px -1px;height:150px;padding:0 20px;margin-top:20px;margin-bottom:20px;border-radius:9px;display:flex;align-items:center;background-color:var(--glass-color);backdrop-filter:blur(2px)}@media screen and (max-width:500px){.head-container{margin:20px 4px;box-shadow:#3c40434d 0 1px 2px,#3c404326 0 1px 3px 1px}}.head-container .avatar{border-radius:9px;max-width:100px;box-shadow:0 0 4px #00000003}.head-container .word{padding-left:14px;font-size:18px;line-height:1.2;color:var(--text-color);flex:1}.head-container .username{font-size:28px}.selector{box-shadow:#0000001a 0 4px 6px -1px,#0000000f 0 2px 4px -1px;padding:20px;background-color:var(--glass-color);backdrop-filter:blur(2px);border-radius:9px;color:#444;margin-bottom:10px}@media screen and (max-width:500px){.selector{margin:20px 4px;box-shadow:#3c40434d 0 1px 2px,#3c404326 0 1px 3px 1px}}.selector .select-item{display:inline-block;padding:10px 0;margin-right:30px;font-size:1.1rem;cursor:pointer;border-bottom:1px solid transparent}.selector .select-item:hover{border-bottom:1px solid #9191ff}.selector .router-link-active{border-bottom:1px solid #0000ff}.selector .hr{border-top:1px solid #080845}.card-block{display:flex;justify-content:space-between}.card-item{flex:1;margin:20px 10px;height:150px;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:0 5px;background-color:#000000ce;color:#fff;border-radius:10%;text-align:center}@media screen and (max-width:500px){.card-item{font-size:12px;height:75px;margin:20px 3px}}.card-item .name,.card-item .value{font-weight:700;font-size:1rem;margin-bottom:5px}@media screen and (max-width:500px){.card-item .name,.card-item .value{font-size:12px;margin-bottom:2px}}.card-item .value{font-weight:400}.card-item .iconpark-icon{width:30px;height:30px;margin-bottom:5px}@media screen and (max-width:500px){.card-item .iconpark-icon{width:20px;height:20px;margin-bottom:2px}}.readme{background-color:var(--bg-main-color);padding:1rem}.discussion-wrapper{background-color:#000000ce;margin:20px;border-radius:3px}@media screen and (max-width:500px){.discussion-wrapper{margin:20px 5px}}.discussion-wrapper p{padding:0 20px;color:#999}.discussion-wrapper p:hover{color:#aaa}.discussion-wrapper a{color:#fff}.discussion-wrapper a:hover{color:#ccc}.discussion-wrapper .discussion-item{padding:4px 10px;font-size:14px;display:flex;align-items:center}.discussion-wrapper .discussion-item>:nth-last-child(2){flex:1;margin-right:auto}.discussion-wrapper .discussion-item .iconpark-icon{width:14px;height:14px;color:#fff}.discussion-wrapper .discussion-item .iconpark-icon:hover{transform:scale(1.5)}.discussion-wrapper .discussion-item:nth-child(n+2){border-top:1px dashed #464646}.head-container .role-tag{font-size:15px;font-weight:400;vertical-align:6px;padding:3px 6px}.search-overlay{--bg-overlay: rgba(0, 0, 0, .1);--bg-card: #ffffff;--bg-muted: #f4f4f5;--border-color: #e4e4e7;--text-main: #09090b;--text-muted: #71717a;--accent: #137930;--accent-text: #ffffff;--ring-color: rgba(24, 24, 27, .1);position:fixed;inset:0;z-index:9999;display:flex;justify-content:center;align-items:flex-start;padding-top:15vh;background:var(--bg-overlay);backdrop-filter:none;outline:none}body.dark-layout .search-overlay{--bg-overlay: rgba(0, 0, 0, .2);--bg-card: #272727;--bg-muted: #2d2d2d;--border-color: #1d1d1dbf;--text-main: #fafafa;--text-muted: #a1a1aa;--accent: #259946;--accent-text: #09090b;--ring-color: rgba(250, 250, 250, .2)}.glass-card{width:90%;max-width:600px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:12px;box-shadow:0 20px 25px -5px #0000001a,0 10px 10px -5px #0000000a;overflow:hidden;position:relative}.glass-tabs{display:flex;align-items:center;padding:0 12px;background:transparent;border-bottom:1px solid var(--border-color)}.tab-btn{border:none;background:transparent;padding:16px;color:var(--text-muted);font-size:14px;font-weight:500;cursor:pointer;display:flex;align-items:center;gap:6px;position:relative;transition:color .2s}.tab-btn:hover,.tab-btn.active{color:var(--text-main)}.tab-btn.active:after{content:"";position:absolute;bottom:-1px;left:0;right:0;height:2px;background:var(--accent)}.tab-icon{width:16px;height:16px}.glass-close{margin-left:auto;background:transparent;border:none;width:28px;height:28px;border-radius:6px;color:var(--text-muted);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .2s}.glass-close:hover{background:var(--bg-muted);color:var(--text-main)}.glass-close svg{width:20px;height:20px;flex-shrink:0;display:block}.glass-content{padding:20px}.sub-nav{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}.sub-pill{padding:4px 12px;background:var(--bg-muted);border:1px solid transparent;border-radius:6px;color:var(--text-muted);font-size:12px;font-weight:500;cursor:pointer;transition:.2s}.sub-pill:not(.active):hover{background:var(--border-color);color:var(--text-main)}body.dark-layout .sub-pill:not(.active):hover{background:#666}.sub-pill.active{background:var(--accent);color:var(--accent-text)}.glass-input-group{display:flex;gap:8px;align-items:center}.glass-input-group input{flex:1;background:var(--bg-card);border:1px solid var(--border-color);border-radius:8px;padding:0 16px;height:44px;color:var(--text-main);font-size:15px;transition:all .2s;min-width:0}.glass-input-group input:focus{outline:none;border-color:var(--text-muted);box-shadow:0 0 0 2px var(--ring-color)}.glass-input-group input::-moz-placeholder{color:var(--text-muted);opacity:.5}.glass-input-group input::placeholder{color:var(--text-muted);opacity:.5}.glass-search-btn{background:var(--accent);color:var(--accent-text);border:none;padding:0 16px;height:44px;border-radius:8px;font-weight:500;font-size:14px;cursor:pointer;display:flex;align-items:center;gap:6px;transition:opacity .2s}.glass-search-btn:hover{opacity:.9}.glass-search-btn svg{width:16px;height:16px}.dynamic-glow{position:absolute;top:10%;left:50%;transform:translate(-50%);width:300px;height:200px;background:radial-gradient(circle,var(--ring-color) 0%,transparent 70%);z-index:-1;pointer-events:none}.modal-fade-enter-active,.modal-fade-leave-active{transition:opacity .15s ease}.modal-fade-enter,.modal-fade-leave-to{opacity:0}@media(max-width:640px){.search-overlay{padding-top:0;background:var(--bg-card)}.glass-card{width:100%;height:100%;border-radius:0;border:none;box-shadow:none}.glass-tabs{padding-top:env(safe-area-inset-top)}.glass-search-btn span{display:none}}.glass-search-btn{white-space:nowrap;flex-shrink:0}.search-history{margin-top:20px;border-top:1px solid var(--border-color);padding-top:15px}.history-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.history-header span{font-size:13px;color:var(--text-muted);font-weight:600}.clear-history-btn{background:transparent;border:none;font-size:12px;color:var(--text-muted);cursor:pointer}.clear-history-btn:hover{color:var(--accent)}.history-list{display:flex;flex-wrap:wrap;gap:8px}.history-item{display:flex;align-items:center;gap:6px;padding:5px 12px;background:var(--bg-muted);border-radius:20px;cursor:pointer;transition:all .2s;border:1px solid transparent}.history-item:hover{background:var(--bg-card);border-color:var(--accent)}.history-keyword{font-size:13px;color:var(--text-main)}.history-scope-tag{font-size:10px;color:var(--accent);background:var(--ring-color);padding:1px 6px;border-radius:4px;opacity:.8}html.nsk-search-open,body.nsk-search-open{overflow:hidden!important}body.nsk-live .post-content p,body.nsk-live .post-content li,body.nsk-live .post-content a,body.nsk-live .post-content td,body.nsk-live .post-content th{overflow-wrap:anywhere;word-break:break-word}body.nsk-live .post-content pre,body.nsk-live .post-content pre *{overflow-wrap:normal;word-break:normal}body.nsk-live .post-content .tide-media{display:block;margin:1.35em 0}body.nsk-live .post-content .tide-media iframe,body.nsk-live .post-content .tide-media video{display:block;width:100%;aspect-ratio:16 / 9;max-height:72vh;border:0;border-radius:8px;background:#000;object-fit:contain;box-shadow:0 18px 46px -28px #0000008c}body.nsk-live .post-content .tide-media-audio{display:flex;flex-direction:column;gap:.55rem;padding:.85rem 1rem;border:1px solid rgba(0,0,0,.1);border-radius:8px;background:var(--bg-sub-color)}body.nsk-live .post-content .tide-media audio{display:block;width:100%;height:42px;accent-color:#2ea44f}body.nsk-live .post-content .tide-media-music audio{margin:8px 0}body.nsk-live .post-content .tide-toc summary{cursor:pointer}body.nsk-live .post-content .tide-toc summary::-webkit-details-marker{display:none}body.nsk-live .post-content .tide-toc summary:before{content:"\\25b8";display:inline-block;margin-right:.45rem;transition:transform .15s ease}body.nsk-live .post-content .tide-toc[open] summary:before{transform:rotate(90deg)}body.nsk-live .post-content .tide-toc ul{margin:0;padding:0 1rem .85rem 1.9rem}body.nsk-live .post-content .tide-toc li{margin:.2rem 0}body.nsk-live .post-content .tide-toc .tide-toc-3{padding-left:1rem;font-size:.85rem}.nsk-modal-mask{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;background:#00000040}.nsk-modal{width:min(520px,100%);max-height:80vh;overflow:auto;box-sizing:border-box;padding:16px 20px;border-radius:8px;background:var(--bg-main-color);color:var(--text-color);box-shadow:0 20px 25px -5px #00000026}.nsk-modal h3{display:flex;align-items:center;justify-content:space-between;margin:0 0 10px;font-size:16px}.nsk-modal .nsk-modal-close{cursor:pointer;color:#888}.nsk-modal .nsk-modal-row{display:flex;gap:10px;padding:4px 0;border-bottom:1px dashed rgba(0,0,0,.08);font-size:13px;line-height:1.5}.nsk-modal .nsk-modal-row b{flex:0 0 84px;color:#888;font-weight:400}.nsk-modal .nsk-modal-row span{min-width:0;flex:1;overflow-wrap:anywhere}@media screen and (max-width:500px){body.nsk-live .mobile-nav{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}body.nsk-live .mobile-nav::-webkit-scrollbar{display:none}body.nsk-live .mobile-nav li{flex:0 0 auto}}body.nsk-live .code-copy-btn{color:#666;background:#0000000f}body.nsk-live .code-copy-btn:hover{background:#0000002e;color:#fff}body.nsk-live .dark-layout .code-copy-btn{color:#ddd;background:#ffffff1a}body.nsk-live .dark-layout .code-copy-btn:hover{background:#fff3}body.nsk-live .code-copy-btn.copied{background:#2ecc71;color:#fff}body.dark-layout .nsk-modal .nsk-modal-row{border-bottom-color:#ffffff1a}body.dark-layout .nsk-modal .nsk-modal-row b{color:#999}body.nsk-live .md-editor .mde-toolbar{display:flex;align-items:center}body.nsk-live .md-editor .mde-toolbar .toolbar-item{margin:0 2px;padding:4px 3px;border-radius:2px;color:#777;cursor:pointer;font-size:12px}body.nsk-live .md-editor .mde-toolbar .toolbar-item:hover{background-color:#0000000d}body.nsk-live .md-editor .mde-toolbar .sep{border-right:1px solid rgba(0,0,0,.2);height:22px;margin:0 2px}body.dark-layout .md-editor .mde-toolbar .toolbar-item{color:#aaa}body.dark-layout .md-editor .mde-toolbar .toolbar-item:hover{background-color:#ffffff14}body.nsk-live .nsk-toast{position:fixed;left:50%;bottom:40px;transform:translate(-50%);z-index:10001;padding:8px 14px;border-radius:4px;background:#000000d1;color:#fff;font-size:13px;pointer-events:none;box-shadow:0 4px 16px #0003}body.nsk-live .md-editor .title-input{padding:5px 20px;border-bottom:1px solid rgba(0,0,0,.1);border-top-left-radius:5px;border-top-right-radius:5px;overflow:hidden}body.nsk-live .md-editor .title-input input{width:100%;border:none;height:28px;line-height:28px;font-size:16px;font-weight:700;background:transparent;color:inherit;outline:none}body.nsk-live .nsk-compose-options{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 20px 0;font-size:13px}body.nsk-live .nsk-compose-options select,body.nsk-live .nsk-compose-options input{border:1px solid rgba(0,0,0,.15);background:var(--bg-main-color);color:var(--text-color);border-radius:4px;padding:4px 8px;font-size:13px;box-sizing:border-box}body.nsk-live .nsk-compose-options select{min-width:120px}body.nsk-live .nsk-compose-options input{flex:1;min-width:140px}body.dark-layout .md-editor .title-input input{color:#ddd}body.dark-layout .nsk-compose-options select,body.dark-layout .nsk-compose-options input{border-color:#fff3}body.nsk-live .comments .nsk-children{list-style:none;margin:6px 0 0 20px;padding:0 0 0 14px;border-left:2px solid rgba(0,0,0,.08)}body.nsk-live .comments .nsk-children>li.content-item{border-bottom:1px solid rgba(0,0,0,.05);padding:8px 0}body.nsk-live .comments .nsk-children>li.content-item:last-child{border-bottom:0}body.nsk-live .comments .nsk-comment-child .avatar-normal{width:32px;height:32px}body.nsk-live .comments .nsk-comment-child .avatar-wrapper{margin-right:8px}body.nsk-live .comment-menu .reply-label{margin-right:0}body.nsk-live .nsk-reply-target{display:flex;align-items:center;justify-content:space-between;padding:5px 12px;background:#2ea44f14;color:var(--link-color);font-size:12px}body.nsk-live .nsk-reply-target b{font-weight:600}body.nsk-live .nsk-reply-target button{border:0;background:transparent;color:#888;font-size:16px;line-height:1;cursor:pointer;padding:0 4px}.dark-layout .nsk-reply-target{background:#2ea44f29;color:#ddd}@media screen and (max-width:500px){body.nsk-live .comments .nsk-children{margin-left:8px;padding-left:10px}body.nsk-live .comments .nsk-children>li.content-item{padding:6px 0}}
`,_e=window.TideTheme&&window.TideTheme.__ns||{};let H=0,A=null,re=[],le=null,$e=null,_=null,K=[],P=!1,fe=0,J=[];const R=(e,t=document)=>t.querySelector(e),C=(e,t=document)=>Array.from(t.querySelectorAll(e));function m(e){return String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}function ze(e){const t=document.createElement("div");t.className="nsk-toast",t.textContent=e||"",document.body.appendChild(t),setTimeout(()=>{try{t.remove()}catch{}},1800)}function x(e,t=""){return`<svg class="iconpark-icon"${t?' style="'+t+'"':""}><use href="#nsk-${e}"></use></svg>`}function D(e){return fetch("/api"+e,{headers:{Accept:"application/json"},credentials:"same-origin"}).then(async t=>{let o=null;try{o=await t.json()}catch{o=null}if(!t.ok||!o||o.ok===!1)throw new Error(o&&o.error||"\u8BF7\u6C42\u5931\u8D25");return o.data})}const ge=new Map;function j(e,t){const o=Date.now(),r=ge.get(e);if(r&&r.expires>o)return r.promise;const a=D(e);return ge.set(e,{expires:o+(t||3e4),promise:a}),a.catch(()=>ge.delete(e)),a}function he(){return document.documentElement.classList.contains("dark")}function Re(){return new URLSearchParams(location.search).get("theme")}function Z(e){const t=Re();if(t){const o=new URL(e,location.origin);o.searchParams.has("theme")||o.searchParams.set("theme",t),e=o.pathname+o.search+o.hash}location.href=e}const De=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:!1});function xe(e){if(!e)return null;if(e instanceof Date)return isNaN(e.getTime())?null:e;let t=String(e).trim();if(!t)return null;/[zZ]$|[+-]\d{2}:?\d{2}$/.test(t)||(t=t.replace(" ","T"),t.includes("T")||(t+="T00:00:00"),t+="+08:00");const o=new Date(t);return isNaN(o.getTime())?null:o}function I(e){const t=xe(e);return t?De.format(t).replace(",",""):""}function ae(e){const t=xe(e);return t?t.toISOString():""}function O(e){const t=xe(e);if(!t)return"";const o=t.getTime(),r=Math.max(0,Math.floor((Date.now()-o)/1e3));if(r<60)return r+"s ago";const a=Math.floor(r/60);if(a<60)return a+"min ago";const i=Math.floor(a/60);return i<24?i+"h "+a%60+"min ago":Math.floor(i/24)+"days ago"}function q(e){return e?e.nickname?String(e.nickname):e.username?String(e.username):e.status==="disabled"?"\u5DF2\u6CE8\u9500":"\u7528\u6237"+(e.id||""):"\u533F\u540D"}function Ce(e){return"/avatars/tide/"+(((Number(e&&e.id)||0)-1)%57+57)%57+".png"}function Oe(e){return e&&e.avatar?e.avatar:Ce(e)}function ne(e,t){const o=Number(e&&e.id)||0,r=Ce(e);return`<img src="${m(Oe(e))}" alt="${m(q(e))}" data-uid="${o}" class="${t||"avatar-normal"}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${r}'">`}function ke(e){return{announce:"announcement",general:"tea",tech:"formula",updates:"receiver",tutorials:"school","wallpaper-phone":"pic-one","wallpaper-desktop":"dashboard-one",theme:"optimize"}[e]||"all-application-73gj9dff"}function Fe(e){return e.category?"/c/"+encodeURIComponent(e.category):"/"}function ve(e,t){const o=Object.assign({},e,t||{}),r=new URLSearchParams;o.q&&r.set("q",o.q),o.tag&&r.set("tag",o.tag),o.sort==="new"&&r.set("sort","new"),o.page&&Number(o.page)>1&&r.set("page",String(o.page));const a=r.toString();return Fe(o)+(a?"?"+a:"")}function je(){const e=location.pathname,t=new URLSearchParams(location.search),o=t.get("sort")==="new"?"new":"latest",r=Math.max(1,parseInt(t.get("page")||"1",10)||1);if(e==="/"||e==="/index.html")return{type:"list",category:t.get("category")||"",q:t.get("q")||"",tag:t.get("tag")||"",sort:o,page:r};if(e==="/login")return{type:"login"};if(e==="/register")return{type:"register"};if(e==="/new")return{type:"compose",category:t.get("category")||""};let a=e.match(/^\/c\/([^/]+)\/?$/);return a?{type:"list",category:decodeURIComponent(a[1]),q:t.get("q")||"",tag:t.get("tag")||"",sort:o,page:r}:(a=e.match(/^\/t\/(\d+)\/?$/),a?{type:"topic",id:Number(a[1]),page:r}:(a=e.match(/^\/u\/(\d+)\/?$/),a?{type:"profile",id:Number(a[1])}:null))}function Ve(){A&&A.isConnected||(A=document.getElementById("nsk-live-style"),A||(A=document.createElement("style"),A.id="nsk-live-style",A.textContent=Ze+`
`+Pe+`
`+Ue,document.head.appendChild(A)))}function Ye(){A&&(A.remove(),A=null),document.body.classList.remove("nsk-live","bg1","bg2","light-layout","dark-layout","nsk-left-open","nsk-drawer-open","nsk-search-open"),document.documentElement.classList.remove("nsk-drawer-open"),document.body.style.position="",document.body.style.top="",document.body.style.width=""}function Ke(){const e=document.getElementById("left-slide-panel");if(!e)return;const t=document.querySelector(".global-mask"),o=document.getElementById("toggle-left-panel"),r=o&&(o.querySelector("a")||o);P||(fe=window.scrollY,P=!0,document.documentElement.classList.add("nsk-drawer-open"),document.body.classList.add("nsk-drawer-open"),document.body.style.position="fixed",document.body.style.top="-"+fe+"px",document.body.style.width="100%"),e.removeAttribute("inert"),e.setAttribute("aria-hidden","false"),e.style.left="0px",r&&r.setAttribute("aria-expanded","true"),t&&(t.style.display="block",requestAnimationFrame(()=>t.classList.add("is-open")))}function de(e){const t=document.getElementById("left-slide-panel"),o=document.querySelector(".global-mask"),r=document.getElementById("toggle-left-panel"),a=r&&(r.querySelector("a")||r);t&&(t.style.left="-100%",t.setAttribute("inert",""),t.setAttribute("aria-hidden","true")),o&&(o.classList.remove("is-open"),setTimeout(()=>{!P&&o&&(o.style.display="none")},220)),P&&(P=!1,document.documentElement.classList.remove("nsk-drawer-open"),document.body.classList.remove("nsk-drawer-open"),document.body.style.position="",document.body.style.top="",document.body.style.width="",window.scrollTo(0,fe)),a&&a.setAttribute("aria-expanded","false"),e&&a&&a.focus({preventScroll:!0})}function Se(){P&&de(!1),document.body.classList.remove("nsk-search-open"),le&&(clearInterval(le),le=null);for(const e of K)try{e()}catch{}K=[];for(const e of re)try{e.remove()}catch{}re=[]}function ye(){H++,Se(),Ye(),document.documentElement.classList.add("nsk-fallback")}function Ee(){const e=he();document.body.classList.toggle("dark-layout",e),document.body.classList.toggle("light-layout",!e)}function Je(){const e=!he();document.documentElement.classList.toggle("dark",e);try{localStorage.setItem("tide-theme",e?"dark":"light")}catch{}Ee(),C(".color-theme-switcher use").forEach(t=>t.setAttribute("href",e?"#nsk-moon":"#nsk-sun-one"))}function W(){return window.matchMedia("(max-width: 500px)").matches}function We(e){return e.type==="list"&&e.q||""}function G(e,t,o,r){const a=m(e.name||"\u6F6E\u6C50 Tide"),i=e.theme&&e.theme.logo?e.theme.logo:"/apple-touch-icon.png",c=x(he()?"moon":"sun-one"),n=m(We(o)),s=t.map(b=>`<li><a href="/c/${encodeURIComponent(b.slug)}">${m(b.name)}</a></li>`).join(""),p=b=>`<form method="get" action="/" class="search-box pure-form" role="search"${b?' style="display:none"':""}>
      <input type="text" id="search-site2" name="q" value="${n}" placeholder="Search" accesskey="/" aria-label="Enter your search term" title="\u8F93\u5165\u641C\u7D22\u5185\u5BB9" role="searchbox" style="height:30px" autocomplete="off">
      <svg class="iconpark-icon search-icon" style="width:17px;height:17px;color:#666"><use href="#nsk-search"></use></svg>
      <input type="submit" value="" style="display:none">
    </form>`,u=`<div class="color-theme-switcher" role="button" tabindex="0" aria-label="\u5207\u6362\u660E\u6697\u4E3B\u9898">${c}</div>`;return r?`<header data-nsk>
        <div id="nsk-head" class="nsk-container">
          <ul class="nav-menu">
            <li id="toggle-left-panel" class="meta-button"><a href="javascript:void(0)" aria-label="\u6253\u5F00\u7248\u5757\u83DC\u5355" aria-controls="left-slide-panel" aria-expanded="false"><svg class="iconpark-icon"><use href="#nsk-hamburger-button-6d5mjlk8"></use></svg></a></li>
            <li style="margin-right: auto;"><a href="/" class="logo-link"><img src="${m(i)}" alt="logo" style="max-height:28px;vertical-align:middle;margin-right:2px"> <span style="vertical-align:middle;">${a}</span></a></li>
            <li id="mobile-search" class="right-button-group"><a href="javascript:void(0)" aria-label="\u641C\u7D22">${x("search")}</a></li>
            <li class="right-button-group color-theme-switcher" role="button" tabindex="0" aria-label="\u5207\u6362\u660E\u6697\u4E3B\u9898">${c}</li>
          </ul>
          ${p(!0)}
        </div>
        <ul class="mobile-nav">
          <li class="${o.type==="list"&&!o.category?"current-category":""}"><a href="/">\u5168\u90E8</a></li>
          ${t.map(b=>`<li class="${o.type==="list"&&o.category===b.slug?"current-category":""}"><a href="/c/${encodeURIComponent(b.slug)}">${m(b.name)}</a></li>`).join("")}
        </ul>
      </header>`:`<header data-nsk>
      <div id="nsk-head" class="nsk-container">
        <strong class="site-title"><a href="/"><img src="${m(i)}" alt="logo" style="max-height:36px;vertical-align:middle"> <span class="title-text" style="vertical-align:middle;">${a}</span><span class="beta-icon">beta</span></a></strong>
        <ul class="nav-menu">${s}</ul>
        ${p(!1)}
        ${u}
      </div>
    </header>`}function ce(e,t){const o=t.type==="list"?t.category:"",r=e.map(a=>`<li class="${o===a.slug?"current-category":""}"><a href="/c/${encodeURIComponent(a.slug)}">${x(ke(a.slug))} <span>${m(a.name)}</span></a></li>`).join("");return`<div id="nsk-left-panel-container" data-nsk>
      <div class="nsk-panel category-list">
        <h4 aria-level="2">${x("all-application-73gj9dff")} <span>\u6240\u6709\u7248\u5757</span></h4>
        <ul>${r}</ul>
      </div>
    </div>`}function X(e,t,o,r){const a=r.type==="list"?r.category:"",i=o.map(n=>`<a href="/c/${encodeURIComponent(n.slug)}" class="${a===n.slug?"selected":""}"><p>${x(ke(n.slug))} <span>${m(n.name)}</span></p></a>`).join("");return`<div class="nsk-drawer-root" data-nsk><div class="global-mask" style="display:none"></div><div id="left-slide-panel" style="left:-100%" role="dialog" aria-modal="true" aria-label="\u7248\u5757\u83DC\u5355" aria-hidden="true" inert>${t?`<div class="user-card-container welcome-new"><h4>\u4F60\u597D\uFF0C${m(q(t))}!</h4><p style="line-height:1.5">\u6B22\u8FCE\u56DE\u5230 ${m(e.name||"\u6F6E\u6C50 Tide")}\u3002</p><div class="P"><a href="/new" class="btn" style="color:white;margin-right:5px;">\u53D1\u5E03\u65B0\u5E16</a> <a href="/u/${t.id}" class="btn" style="color:white;margin-right:5px;">\u4E2A\u4EBA\u4E3B\u9875</a> <a href="/settings" class="btn" style="color:white;margin-right:5px;">\u8BBE\u7F6E</a> <a href="/login" class="btn" data-nsk-logout style="color:white">\u9000\u51FA</a></div></div>`:'<div class="user-card-container welcome-new"><h4>\u4F60\u597D\u554A\uFF0C\u964C\u751F\u4EBA!</h4><p style="line-height:1.5">\u6211\u7684\u670B\u53CB\uFF0C\u770B\u8D77\u6765\u4F60\u662F\u65B0\u6765\u7684\uFF0C\u5982\u679C\u60F3\u53C2\u4E0E\u5230\u8BA8\u8BBA\u4E2D\uFF0C\u70B9\u51FB\u4E0B\u9762\u7684\u6309\u94AE\uFF01</p><p></p><div class="P"><a href="/login" rel="nofollow" class="btn" style="color:white;margin-right:5px;">\u767B\u5F55</a> <a href="/register" rel="nofollow" class="btn" style="color:white">\u6CE8\u518C</a></div></div>'}<div class="category-mobile"><h2>${x("all-application-73gj9dff")} <span>\u6240\u6709\u677F\u5757</span></h2><div>${i}</div></div></div></div>`}function Ge(e){let t=document.getElementById("nsk-whois-mask");t||(t=document.createElement("div"),t.id="nsk-whois-mask",t.className="nsk-modal-mask",t.setAttribute("data-nsk",""),document.body.appendChild(t),t.addEventListener("click",o=>{o.target===t&&t.remove()})),t.innerHTML=`<div class="nsk-modal"><h3><span>WHOIS ${m(e)}</span><span class="nsk-modal-close">\xD7</span></h3><div class="nsk-modal-row"><span>\u6B63\u5728\u67E5\u8BE2\u6CE8\u518C\u4FE1\u606F\u2026</span></div></div>`,t.querySelector(".nsk-modal-close").addEventListener("click",()=>t.remove()),D("/tools/whois?domain="+encodeURIComponent(e)).then(o=>{const r=o||{},a=(n,s)=>`<div class="nsk-modal-row"><b>${n}</b><span>${m(s||"\u2014")}</span></div>`,i=Array.isArray(r.statuses)&&r.statuses.length?r.statuses.join(" / "):"",c=Array.isArray(r.nameservers)&&r.nameservers.length?r.nameservers.join(" / "):"";t.querySelector(".nsk-modal").innerHTML=`<h3><span>WHOIS ${m(r.domain||e)}</span><span class="nsk-modal-close">\xD7</span></h3>
        ${a("\u6CE8\u518C\u5546",r.registrar)}${a("\u6CE8\u518C\u4EBA",r.registrant||"\u672A\u516C\u5F00")}
        ${a("\u6CE8\u518C\u65F6\u95F4",r.registered?I(r.registered):"")}${a("\u66F4\u65B0\u65F6\u95F4",r.updated?I(r.updated):"")}${a("\u5230\u671F\u65F6\u95F4",r.expires?I(r.expires):"")}
        ${a("\u57DF\u540D\u72B6\u6001",i)}${a("DNS \u670D\u52A1\u5668",c)}
        <div class="nsk-modal-row"><span style="color:#888;font-size:12px">\u6570\u636E\u6765\u81EA\u516C\u5F00 RDAP \u67E5\u8BE2\uFF0C\u4EC5\u4F9B\u53C2\u8003\u3002</span></div>`,t.querySelector(".nsk-modal-close").addEventListener("click",()=>t.remove())}).catch(o=>{const r=t.querySelector(".nsk-modal");r&&(r.innerHTML=`<h3><span>WHOIS ${m(e)}</span><span class="nsk-modal-close">\xD7</span></h3><div class="nsk-modal-row"><span>${m(o.message||"\u67E5\u8BE2\u5931\u8D25")}</span></div>`);const a=t.querySelector(".nsk-modal-close");a&&a.addEventListener("click",()=>t.remove())})}function Xe(e){const t=(e||[]).map(o=>`<button type="button" class="sub-pill" data-search-cat="${m(o.slug)}">${m(o.name)}</button>`).join("");return`<div class="search-overlay" style="display:none" role="dialog" aria-modal="true" aria-label="\u641C\u7D22">
      <div class="glass-card">
        <div class="glass-tabs">
          <button type="button" class="tab-btn active">${x("search")} <span>\u5E16\u5B50</span></button>
          <button type="button" class="glass-close" aria-label="\u5173\u95ED\u641C\u7D22">${x("close")}</button>
        </div>
        <div class="glass-content">
          <div class="sub-nav"><button type="button" class="sub-pill active" data-search-cat="">\u5168\u90E8</button>${t}</div>
          <div class="glass-input-group"><input type="text" id="nsk-search-input" placeholder="\u641C\u7D22\u5E16\u5B50..." autocomplete="off" enterkeyhint="search" aria-label="\u641C\u7D22\u5E16\u5B50"><button type="button" class="glass-search-btn">${x("search")}<span>\u641C\u7D22</span></button></div>
          <div class="search-history" style="display:none"><div class="history-header"><span>\u641C\u7D22\u5386\u53F2</span><button type="button" class="clear-history-btn">\u6E05\u9664</button></div><div class="history-list"></div></div>
        </div>
      </div>
    </div>`}function Qe(e){let t=document.querySelector(".search-overlay");if(t)return t;const o=document.createElement("div");return o.innerHTML=Xe(e),t=o.firstElementChild,t?(t.setAttribute("data-nsk",""),document.body.appendChild(t),re.push(t),t):null}function Le(e){const t=new Map;for(const o of e||[])o&&o.id&&!t.has(o.id)&&t.set(o.id,o);return Array.from(t.values())}function pe(e,t,o,r){const i=[["/apps","diamonds","\u5E94\u7528\u4E2D\u5FC3"],["/p/tide_docs","balance-two","\u6587\u6863\u4E2D\u5FC3"],["/p/tide_daily-wallpaper","optimize","\u6BCF\u65E5\u58C1\u7EB8"],["/tags","key","\u6807\u7B7E"],["/more","cooperative-handshake","\u66F4\u591A\u5165\u53E3"],["/bookmarks","link","\u6211\u7684\u6536\u85CF"]].map(([u,b,h])=>`<li><a href="${u}">${x(b)} <span>${h}</span></a></li>`).join(""),c=t?`<div class="nsk-panel"><h4>\u4F60\u597D\uFF0C${m(q(t))}!</h4><div class="small-margin">\u6B22\u8FCE\u56DE\u5230 ${m(e.name||"\u6F6E\u6C50 Tide")}\u3002</div><div class="small-margin"><a href="/new" class="btn" style="color:white;margin-right:5px;">\u53D1\u5E03\u65B0\u5E16</a> <a href="/u/${t.id}" class="btn" style="color:white;margin-right:5px;">\u4E2A\u4EBA\u4E3B\u9875</a> <a href="/settings" class="btn" style="color:white;margin-right:5px;">\u8BBE\u7F6E</a> <a href="/login" class="btn" data-nsk-logout style="color:white">\u9000\u51FA</a></div></div>`:'<div class="nsk-panel"><h4>\u4F60\u597D\u554A\uFF0C\u964C\u751F\u4EBA!</h4><div class="small-margin">\u6211\u7684\u670B\u53CB\uFF0C\u770B\u8D77\u6765\u4F60\u662F\u65B0\u6765\u7684\uFF0C\u5982\u679C\u60F3\u53C2\u4E0E\u5230\u8BA8\u8BBA\u4E2D\uFF0C\u70B9\u51FB\u4E0B\u9762\u7684\u6309\u94AE\uFF01</div><div class="small-margin"><a href="/login" rel="nofollow" class="btn" style="color:white;margin-right:5px;">\u767B\u5F55</a> <a href="/register" rel="nofollow" class="btn" style="color:white">\u6CE8\u518C</a></div></div>',n=`<div class="nsk-panel category-list"><h4 aria-level="2">${x("all-application-73gj9dff")} <span>\u6240\u6709\u7248\u5757</span></h4><ul>${(o||[]).map(u=>`<li><a href="/c/${encodeURIComponent(u.slug)}">${x(ke(u.slug))} <span>${m(u.name)}</span></a></li>`).join("")}</ul></div>`,s=e.stats&&e.stats.users?e.stats.users:0,p=(r||[]).length?`<h4 aria-level="2">\u{1F389}\u6B22\u8FCE\u65B0\u7528\u6237\u{1F389}</h4><div class="nsk-new-member-board">${r.slice(0,8).map(u=>`<div class="new-member-item"><a href="/u/${u.id}" title="${m(q(u))}">${ne(u)}</a><div>${m(q(u))}</div></div>`).join("")}</div>`:"";return`${c}
      <div class="nsk-panel quick-access"><h4 aria-level="2">${x("rocket-one")} <span>\u5FEB\u6377\u529F\u80FD\u533A</span></h4><ul role="nav">${i}</ul></div>
      ${n}
      <div class="nsk-panel"><h4 aria-level="2">\u{1F4C8}\u7528\u6237\u6570\u76EE\u{1F4C8}</h4><div style="padding: 5px 20px;">\u76EE\u524D\u8BBA\u575B\u5171\u6709${s}\u4F4Dseeker</div>${p}</div>`}function Q(){return`<div id="fast-nav-button-group" data-nsk><div id="back-to-top" class="nav-item-btn" role="button" title="\u56DE\u5230\u9876\u90E8">${x("up")}</div><div id="back-to-parent" class="nav-item-btn" role="button" title="\u8FD4\u56DE\u4E0A\u4E00\u7EA7">${x("back")}</div><div id="back-to-bottom" class="nav-item-btn" role="button" title="\u56DE\u5230\u5E95\u90E8">${x("down")}</div></div>`}function ee(){const e=t=>`<svg class="iconpark-icon" style="width:32px;height:32px;color:#999"><use href="#nsk-${t}"></use></svg>`;return`<footer data-nsk><div class="contain">
      <div class="col pc"><div class="group-head-link">\u76F8\u5173\u7F51\u7AD9</div><ul><a href="https://gitea.com/xkd/bbs" target="_blank" rel="noopener external nofollow"><li>Gitea \u4ED3\u5E93</li></a><a href="/p/tide_docs" target="_blank"><li>\u6587\u6863\u4E2D\u5FC3</li></a><a href="/apps" target="_blank"><li>\u5E94\u7528\u4E2D\u5FC3</li></a></ul></div>
      <div class="col pc"><div class="group-head-link">\u7AD9\u5185\u5BFC\u822A</div><ul><a href="/about"><li>\u5173\u4E8E\u672C\u7AD9</li></a><a href="/c/theme"><li>\u4E3B\u9898\u7248\u5757</li></a><a href="/tags"><li>\u6807\u7B7E</li></a><a href="/feed.xml"><li>RSS\u8BA2\u9605</li></a><a href="/sitemap.xml"><li>sitemap</li></a></ul></div>
      <div class="col"><div class="group-head-link">\u4E3B\u9898\u4E0E\u6587\u6863</div><ul><a href="/apps"><li>\u5E94\u7528\u4E2D\u5FC3</li></a><a href="/p/tide_docs"><li>\u6587\u6863\u4E2D\u5FC3</li></a><a href="/p/tide_docs?slug=plugins"><li>\u63D2\u4EF6\u5F00\u53D1</li></a><a href="/p/tide_docs?slug=themes"><li>\u4E3B\u9898\u5F00\u53D1</li></a><a href="/p/tide_daily-wallpaper"><li>\u6BCF\u65E5\u58C1\u7EB8</li></a></ul></div>
      <div class="col pc"><div class="group-head-link">\u9879\u76EE</div><ul><a href="https://gitea.com/xkd/bbs" target="_blank" rel="noopener external nofollow"><li>\u6E90\u7801\u4ED3\u5E93</li></a><a href="/api/site" target="_blank"><li>\u7AD9\u70B9\u4FE1\u606F API</li></a><a href="/more"><li>\u66F4\u591A\u5165\u53E3</li></a></ul></div>
      <div class="col social"><div class="group-head-link">\u8054\u7CFB\u6211\u4EEC</div><ul><li><a href="https://gitea.com/xkd/bbs" target="_blank" rel="noopener external nofollow" title="Gitea">${e("link")}</a></li><li><a href="/feed.xml" title="RSS">${e("cooperative-handshake")}</a></li></ul></div>
      <div class="foot"><div style="text-align:center;color:#999;padding:5px 0;">Copyright \xA9 2026 Tide \xB7 MIT License</div></div>
    </div></footer>`}function ue(e,t,o,r,a){if(!t||t<=0)return"";const i=a||(s=>ve(e,{page:s}));o=Math.max(1,Math.min(o,t));const c=[];if(t<=5)for(let s=1;s<=t;s++)c.push(s);else o<=3?c.push(1,2,3,4,5,"\u2026",t):o>=t-2?c.push(1,"\u2026",t-4,t-3,t-2,t-1,t):c.push(1,"\u2026",o-1,o,o+1,"\u2026",t);let n="";n+=o>1?`<a href="${i(o-1)}" class="pager-prev"><div class="triangle-left"></div></a>`:'<span aria-disabled="true" class="pager-prev"><div class="triangle-left"></div></span>';for(let s=0;s<c.length;s++){const p=c[s];if(p==="\u2026"){const u=c[s+1];typeof u=="number"?(n+=`<a href="${i(u)}" class="pager-pos" aria-label="page${u}"><span class="ellipsis">..</span>${u}</a>`,s++):n+='<span aria-disabled="true" class="pager-pos ellipsis">..</span>';continue}p===o?n+=`<span href="${i(p)}" aria-label="page${p}" aria-current="page" class="pager-pos pager-cur">${p}</span>`:n+=`<a href="${i(p)}" aria-label="page${p}" class="pager-pos">${p}</a>`}return n+=o<t?`<a href="${i(o+1)}" rel="next" class="pager-next"><div class="triangle-right"></div></a>`:'<span aria-disabled="true" class="pager-next"><div class="triangle-right"></div></span>',`<div class="nsk-pager ${r||""}"><div role="navigation" aria-label="pagination">${n}</div></div>`}function Me(e,t){const o=e.user||{},r=e.category||{},a=m(q(o)),i=e.pinned?'<span title="\u7F6E\u9876"><svg class="iconpark-icon pined circle-icon" style="width:15px;height:15px"><use href="#nsk-pin"></use></svg></span>':"",c=x("lightning"),n=e.lastPostUserId||0,s=e.__lastUser||(o.id&&o.id===n?o:null);return`<li class="post-list-item${t?" "+t:""}">
      <a href="/u/${o.id||0}" title="${a}">${ne(o)}</a>
      <div class="post-list-content">
        <div role="heading" aria-level="3" class="post-title"><a href="/t/${e.id}" title="${m(e.title)}">${m(e.title)}</a> ${i}</div>
        <div class="post-info">
          <span class="info-item info-author">${x("user")} <a href="/u/${o.id||0}">${a}</a></span>
          <span class="info-item info-views">${x("eyes")} <span title="${Number(e.views||0)} views">${Number(e.views||0)}</span></span>
          <span title="${Number(e.replyCount||0)} comments" class="info-item info-comments-count">${x("comments")} <span title="${Number(e.replyCount||0)} comments">${Number(e.replyCount||0)}</span></span>
          ${n?`<span class="info-item info-last-commenter">${c} <a href="/u/${n}">${s?m(q(s)):"\u7528\u6237"+n}</a></span>`:""}
          <a href="/t/${e.id}" class="info-item info-last-comment-time"><time title="${I(e.lastPostAt||e.createdAt)}" datetime="${m(ae(e.lastPostAt||e.createdAt))}">${O(e.lastPostAt||e.createdAt)}</time></a>
          ${_?"":`<a href="/c/${encodeURIComponent(r.slug||"")}" class="info-item post-category">${m(r.name||"")}</a>`}
        </div>
      </div>
    </li>`}function F(e){Se();const t=document.createElement("div");for(t.innerHTML=e.join("");t.firstChild;){const r=t.firstChild;t.removeChild(r),r.nodeType===1&&(r.setAttribute("data-nsk",""),document.body.appendChild(r),re.push(r))}const o=document.createElement("div");o.className="image-box",o.style.display="none",o.setAttribute("data-nsk",""),document.body.appendChild(o),re.push(o)}function te(e){C(".color-theme-switcher").forEach(l=>l.addEventListener("click",Je)),C("[data-nsk-logout]").forEach(l=>l.addEventListener("click",async f=>{f.preventDefault();try{await fetch("/api/auth/logout",{method:"POST",credentials:"same-origin"})}catch{}Z("/")})),C("form.search-box").forEach(l=>l.addEventListener("submit",f=>{f.preventDefault();const g=l.querySelector("input[name=q]"),d=g?g.value.trim():"";Z(d?"/?q="+encodeURIComponent(d):"/")}));const t=Qe(J),o=t?t.querySelector("#nsk-search-input"):null;let r="";const a="nsk-search-history",i=()=>{try{const l=JSON.parse(localStorage.getItem(a)||"[]");return Array.isArray(l)?l.filter(f=>typeof f=="string").slice(0,10):[]}catch{return[]}},c=l=>{const f=[l].concat(i().filter(g=>g!==l)).slice(0,10);try{localStorage.setItem(a,JSON.stringify(f))}catch{}},n=()=>{if(!o)return;const l=o.value.trim();if(!l){o.focus();return}c(l);const f=r;u();const g=f?"/c/"+encodeURIComponent(f):"/";Z(g+"?q="+encodeURIComponent(l))},s=()=>{if(!t)return;const l=t.querySelector(".search-history"),f=t.querySelector(".history-list");if(!f)return;const g=i();f.innerHTML=g.map(d=>`<div class="history-item" data-search-history="${m(d)}"><span class="history-keyword">${m(d)}</span><span class="history-scope-tag">\u5E16\u5B50</span></div>`).join(""),l&&(l.style.display=g.length?"block":"none"),C(".history-item",f).forEach(d=>d.addEventListener("click",()=>{o&&(o.value=d.dataset.searchHistory||"",n())}))},p=()=>{if(!t)return;t.style.display="flex",document.body.classList.add("nsk-search-open");const l=document.getElementById("search-site2");l&&o&&!o.value&&(o.value=l.value||""),s(),setTimeout(()=>{o&&(o.focus(),o.select())},30)},u=()=>{t&&(t.style.display="none",document.body.classList.remove("nsk-search-open"))};if(t){const l=t.querySelector(".glass-close");l&&l.addEventListener("click",u),t.addEventListener("click",d=>{d.target===t&&u()});const f=t.querySelector(".glass-search-btn");f&&f.addEventListener("click",n),t.querySelectorAll(".sub-pill").forEach(d=>d.addEventListener("click",()=>{r=d.dataset.searchCat||"",t.querySelectorAll(".sub-pill").forEach($=>$.classList.toggle("active",$===d))})),o&&o.addEventListener("keydown",d=>{d.key==="Enter"&&(d.preventDefault(),n())});const g=t.querySelector(".clear-history-btn");g&&g.addEventListener("click",()=>{try{localStorage.removeItem(a)}catch{}s()})}C(".search-box .search-icon").forEach(l=>l.addEventListener("click",f=>{f.preventDefault(),f.stopPropagation(),p()}));const b=document.getElementById("mobile-search");b&&b.addEventListener("click",p);const h=l=>{if(t&&t.style.display!=="none"&&l.key==="Escape"){u();return}const f=document.activeElement&&document.activeElement.tagName||"";!(/INPUT|TEXTAREA|SELECT/.test(f)||document.activeElement&&document.activeElement.isContentEditable)&&(l.key==="/"&&!l.ctrlKey&&!l.metaKey&&!l.altKey||(l.ctrlKey||l.metaKey)&&l.key.toLowerCase()==="k")&&(l.preventDefault(),p())};document.addEventListener("keydown",h),K.push(()=>document.removeEventListener("keydown",h));const k=document.getElementById("toggle-left-panel");k&&k.addEventListener("click",()=>{P?de(!0):Ke()});const M=document.querySelector(".global-mask");if(M&&M.addEventListener("click",()=>de(!0)),document.getElementById("left-slide-panel")){const l=f=>{f.key==="Escape"&&P&&de(!0)};document.addEventListener("keydown",l),K.push(()=>document.removeEventListener("keydown",l))}const E=document.getElementById("back-to-top"),L=document.getElementById("back-to-bottom"),z=document.getElementById("back-to-parent");if(z&&z.addEventListener("click",()=>{history.length>1?history.back():location.href="/"}),E&&E.addEventListener("click",()=>window.scrollTo({top:0,behavior:"smooth"})),L&&L.addEventListener("click",()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:"smooth"})),E||L){const l=()=>{const f=window.scrollY,g=document.documentElement.scrollHeight-window.innerHeight;E&&(E.style.display=f>300?"flex":"none"),L&&(L.style.display=g>300&&f<g-300?"flex":"none")};window.addEventListener("scroll",l,{passive:!0}),K.push(()=>window.removeEventListener("scroll",l)),l()}C(".tide-media-music[data-src]").forEach(l=>{if(l.querySelector("audio"))return;const f=l.getAttribute("data-src");if(!f)return;const g=document.createElement("audio");g.controls=!0,g.preload="metadata",g.src=f,l.appendChild(g)}),C(".post-content img").forEach(l=>{l.getAttribute("loading")||l.setAttribute("loading","lazy"),l.getAttribute("decoding")||l.setAttribute("decoding","async")}),C("[data-nsk-menu-unsupported]").forEach(l=>l.addEventListener("click",()=>ze("\u8BE5\u529F\u80FD\u5728 Tide \u4E2D\u6682\u672A\u5F00\u653E"))),C(".post-content pre").forEach(l=>{if(l.parentElement&&l.parentElement.classList.contains("code-copy-wrapper"))return;const f=document.createElement("div");f.className="code-copy-wrapper",l.parentNode.insertBefore(f,l),f.appendChild(l);const g=document.createElement("button");g.type="button",g.className="code-copy-btn",g.title="\u590D\u5236\u4EE3\u7801",g.setAttribute("aria-label","\u590D\u5236\u4EE3\u7801"),g.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15V5a2 2 0 0 1 2-2h10"></path></svg>',g.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(l.innerText),g.classList.add("copied"),setTimeout(()=>g.classList.remove("copied"),1200)}catch{}}),f.appendChild(g)}),C(".tide-whois-btn").forEach(l=>l.addEventListener("click",f=>{f.preventDefault(),f.stopPropagation();const g=l.getAttribute("data-domain");g&&Ge(g)}));const w=document.querySelector(".image-box");w&&(w.addEventListener("click",()=>{w.style.display="none",w.innerHTML=""}),C(".post-content img").forEach(l=>l.addEventListener("click",f=>{f.stopPropagation();const g=l.cloneNode(!0);g.removeAttribute("loading"),w.innerHTML="",w.appendChild(g),w.style.display="block"})))}function et(e){F([`<section id="nsk-frame" data-nsk><div id="nsk-body" class="nsk-container"><div id="nsk-body-left"><div class="nsk-error">${m(e)}</div></div></div></section>`])}async function tt(e,t){const o=new URLSearchParams({page:String(e.page),size:"50"});e.category&&o.set("category",e.category),e.q&&o.set("q",e.q),e.tag&&o.set("tag",e.tag),o.set("sort",e.sort==="new"?"new":"latest");const r=new URLSearchParams({page:"1",size:"5",sort:"hot"});e.category&&r.set("category",e.category);const[a,i,c,n,s]=await Promise.all([j("/site"),j("/auth/me").catch(()=>null),j("/categories"),D("/topics?"+o.toString()),j("/topics?"+r.toString(),3e4).catch(()=>({items:[]}))]);if(t!==H)return;const p=c.items||[];J=p;const u=n.items||[],b=s.items||[],h=new Map,k=d=>{d&&d.id&&h.set(d.id,d)};u.concat(b).forEach(d=>k(d.user));const M=[...new Set(u.concat(b).map(d=>d.lastPostUserId).filter(d=>d&&!h.has(d)))];if(M.length&&(await Promise.all(M.map($=>j("/users/"+$,3e5).then(T=>T.user).catch(()=>null)))).forEach(k),t!==H)return;u.concat(b).forEach(d=>{d.__lastUser=h.get(d.lastPostUserId)||(d.user&&d.user.id===d.lastPostUserId?d.user:null)});const E=Le(u.map(d=>d.user)),L=Math.max(1,Math.ceil((n.total||0)/50)),z=W();_=z;const w=`<div class="sorter">
      <a href="${ve(e,{sort:"latest",page:1})}" class="${e.sort==="new"?"":"selected"}">\u65B0\u8BC4\u8BBA</a>
      <a href="${ve(e,{sort:"new",page:1})}" class="${e.sort==="new"?"selected":""}">\u65B0\u5E16\u5B50</a>
    </div>`;let l="";b.length&&(l=`<div class="topic-carousel-wrapper">
        <ul class="post-list topic-carousel-panel">
          ${b.map((d,$)=>Me(d,"topic-carousel-item"+($===0?" is-active":""))).join("")}
          <div class="carousel-mask"></div>
        </ul>
        <div class="topic-carousel-index-wrapper">${b.map((d,$)=>`<div class="topic-carousel-index-item${$===0?" current-carousel-index-item":""}" data-index="${$}"></div>`).join("")}</div>
      </div>`);const f=u.length?`<ul class="post-list">${u.map(d=>Me(d)).join("")}</ul>`:'<ul class="post-list"><li class="nsk-empty">\u8FD9\u91CC\u8FD8\u6CA1\u6709\u4E3B\u9898</li></ul>',g=`<div class="post-list-controler">${w}${ue(e,L,e.page,"pager-top")}</div>
      ${l}
      ${f}
      ${ue(e,L,e.page,"pager-bottom")}`;if(F([Y,G(a,p,e,z),`<section id="nsk-frame" data-nsk><div id="nsk-body" class="nsk-container">
        ${ce(p,e)}
        <div id="nsk-body-left">${g}</div>
        <div id="nsk-right-panel-container">${pe(a,i,p,E)}</div>
      </div></section>`,ee(),Q(),z?X(a,i,p,e):""]),te(a),b.length>1){const d=C(".topic-carousel-item"),$=C(".topic-carousel-index-item");let T=0;const V=U=>{T=(U+d.length)%d.length,d.forEach((v,S)=>v.classList.toggle("is-active",S===T)),$.forEach((v,S)=>v.classList.toggle("current-carousel-index-item",S===T))};$.forEach(U=>U.addEventListener("click",()=>V(Number(U.dataset.index)||0))),le=setInterval(()=>V(T+1),5e3)}document.title=(e.q?`\u641C\u7D22 ${e.q} - `:"")+(a.name||"\u6F6E\u6C50 Tide")}function ot(e,t,o,r,a){const i=m(q(e)),c=e&&e.role==="admin"?'<span class="role-tag role-admin nsk-badge">\u7BA1\u7406\u5458</span>':"",n=t||"";let s="";if(a){const p=new Date(n).getTime(),u=new Date(a).getTime();isFinite(p)&&isFinite(u)&&u>p+6e4&&(s=`<span title="Edited ${I(a)} by ${i}" class="date-updated">edited ${O(a)}</span>`)}return`<div class="nsk-content-meta-info">
      <div class="avatar-wrapper"><a title="${i}" href="/u/${e&&e.id?e.id:0}">${ne(e)}</a></div>
      <div>
        <div class="author-info"><a href="/u/${e&&e.id?e.id:0}" class="author-name">${i}</a>${c}${r||""}</div>
        <div class="content-info"><span class="date-created"><time title="${I(n)}" datetime="${m(ae(n))}">${O(n)}</time></span>${s}</div>
      </div>
      <div class="floor-link-wrapper"><a href="#${o}" class="floor-link">#${o}</a></div>
    </div>`}function qe(e,t,o,r,a,i){let c=`<div class="comment-menu">
      <div title="\u70B9\u8D5E" class="menu-item${o?" clicked":""}" data-nsk-like="${e}" data-nsk-like-kind="${t}">${x("good-one")}<span>${Number(r||0)}</span></div>
      <div title="\u52A0\u9E21\u817F" class="menu-item" data-nsk-menu-unsupported="1">${x("chicken-leg")}<span>0</span></div>
      <div title="\u53CD\u5BF9" class="menu-item" data-nsk-menu-unsupported="1">${x("bad-one")}<span>0</span></div>`;return a!==void 0&&(c+=`<div title="\u6536\u85CF" class="menu-item${a?" clicked":""}" data-nsk-bookmark="${e}">${x("star-6negdgdk")}<span>${a?1:0}</span></div>`),t==="post"&&(c+=`<div title="\u56DE\u590D" class="menu-item reply-label" data-nsk-reply-to="${e}" data-nsk-reply-name="${m(i||"")}">${x("comments")}<span>\u56DE\u590D</span></div>`),c+"</div>"}function B(e,t){const o=e.querySelector("[data-nsk-auth-error]");o&&(o.textContent=t||"",o.style.display=t?"block":"none")}function Te(){const e=R("[data-nsk-login]"),t=document.querySelector("[data-nsk-sms]");t&&t.addEventListener("click",a=>{a.preventDefault(),alert("\u77ED\u4FE1\u52A8\u6001\u9A8C\u8BC1\u6682\u672A\u5F00\u653E\uFF0C\u8BF7\u4F7F\u7528\u5BC6\u7801\u767B\u5F55\u3002")}),e&&e.addEventListener("submit",async a=>{a.preventDefault();const i=(e.querySelector("#stacked-email").value||"").trim(),c=e.querySelector("#stacked-password").value||"";if(!i||!c){B(e,"\u8BF7\u8F93\u5165\u7528\u6237\u540D/\u90AE\u7BB1\u548C\u5BC6\u7801");return}const n=e.querySelector("button[type=submit]");n&&(n.disabled=!0);try{const s=await fetch("/api/auth/login",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({identity:i,password:c,captchaToken:""})}),p=await s.json().catch(()=>null);if(!s.ok||!p||p.ok===!1)throw new Error(p&&p.error||"\u767B\u5F55\u5931\u8D25");if(p.data&&p.data.twoFactorRequired){o(e,p.data.challenge||"");return}const u=new URLSearchParams(location.search).get("next")||"/";Z(u)}catch(s){B(e,s.message||"\u767B\u5F55\u5931\u8D25"),n&&(n.disabled=!1)}});function o(a,i){const c=a.closest("#login-panel");if(!c)return;c.innerHTML=`<form class="pure-form pure-form-stacked" data-nsk-2fa>
        <fieldset>
          <legend>\u4E24\u6B65\u9A8C\u8BC1</legend>
          <label for="stacked-otp">\u9A8C\u8BC1\u7801 / \u6062\u590D\u7801</label>
          <input id="stacked-otp" type="text" inputmode="numeric" autocomplete="one-time-code" placeholder="000000 \u6216 xxxx-xxxx">
          <div class="nsk-form-error" data-nsk-auth-error style="display:none"></div>
          <div class="login-btn-group"><button type="submit" class="pure-button"> \u9A8C\u8BC1 </button><span><a href="/login">\u8FD4\u56DE\u767B\u5F55</a></span></div>
        </fieldset>
      </form>`;const n=c.querySelector("[data-nsk-2fa]");n.addEventListener("submit",async s=>{s.preventDefault();const p=(n.querySelector("#stacked-otp").value||"").trim();if(!p){B(n,"\u8BF7\u8F93\u5165\u9A8C\u8BC1\u7801\u6216\u6062\u590D\u7801");return}const u=n.querySelector("button[type=submit]");u&&(u.disabled=!0);try{const b=await fetch("/api/auth/2fa/verify",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({challenge:i,code:p})}),h=await b.json().catch(()=>null);if(!b.ok||!h||h.ok===!1)throw new Error(h&&h.error||"\u9A8C\u8BC1\u5931\u8D25");const k=new URLSearchParams(location.search).get("next")||"/";Z(k)}catch(b){B(n,b.message||"\u9A8C\u8BC1\u5931\u8D25"),u&&(u.disabled=!1)}})}const r=R("[data-nsk-register]");r&&r.addEventListener("submit",async a=>{a.preventDefault();const i=(r.querySelector("#stacked-username").value||"").trim(),c=(r.querySelector("#stacked-email").value||"").trim(),n=r.querySelector("#stacked-password").value||"",s=r.querySelector("#password-reinput").value||"";if(!i||!c||!n){B(r,"\u8BF7\u586B\u5199\u7528\u6237\u540D\u3001\u90AE\u7BB1\u548C\u5BC6\u7801");return}if(n!==s){B(r,"\u4E24\u6B21\u8F93\u5165\u7684\u5BC6\u7801\u4E0D\u4E00\u81F4");return}const p=r.querySelector("input[name=contact-method]:checked");if(p&&p.value==="phone"){B(r,"\u624B\u673A\u53F7\u9A8C\u8BC1\u6682\u672A\u5F00\u653E\uFF0C\u8BF7\u9009\u62E9\u90AE\u7BB1\u9A8C\u8BC1");return}const u=r.querySelector("#agree-tos");if(u&&!u.checked){B(r,"\u8BF7\u5148\u52FE\u9009\u540C\u610F\u670D\u52A1\u6761\u6B3E\u534F\u8BAE");return}const b=r.querySelector("button[type=submit]");b&&(b.disabled=!0);try{const h=await fetch("/api/auth/register",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:i,email:c,password:n,captchaToken:""})}),k=await h.json().catch(()=>null);if(!h.ok||!k||k.ok===!1)throw new Error(k&&k.error||"\u6CE8\u518C\u5931\u8D25");if(k.data&&k.data.verificationRequired){B(r,"\u6CE8\u518C\u6210\u529F\uFF0C\u8BF7\u5148\u5B8C\u6210\u90AE\u7BB1\u9A8C\u8BC1\u540E\u518D\u767B\u5F55"),b&&(b.disabled=!1);return}Z("/")}catch(h){B(r,h.message||"\u6CE8\u518C\u5931\u8D25"),b&&(b.disabled=!1)}})}async function rt(e,t){const[o,r,a,i]=await Promise.all([j("/site"),j("/auth/me").catch(()=>null),j("/categories"),D("/users/"+e.id)]);if(t!==H)return;const c=a.items||[];J=c;const n=W();_=n;const s=i.user||{},p=i.topics||[],u=i.replies||[],b=location.hash==="#/discussions"?"discussions":location.hash==="#/comments"?"comments":"general",h=(d,$)=>`<a href="#/${d}" class="select-item${b===d?" router-link-active":""}">${$}</a>`,k=new Date(s.createdAt||"").getTime(),M=isFinite(k)?Math.max(0,Math.floor((Date.now()-k)/864e5)):0,E=s.level||Math.max(1,Math.floor(Math.sqrt(Number(s.points||0)/10))+1),L=(d,$,T,V)=>{const U=`<div>${x(d)}<div class="name">${$}</div><div class="value">${m(T)}</div></div>`;return V?`<a href="${V}" class="card-item">${U}</a>`:`<div class="card-item">${x(d)}<div class="name">${$}</div><div class="value">${m(T)}</div></div>`};let z="";if(b==="discussions")z=`<div class="discussion-wrapper">${p.length?p.map(d=>`<a class="discussion-item" href="/t/${d.id}"><p>${m(d.title||"")}</p><p><time title="${I(d.lastPostAt||d.createdAt)}" datetime="${m(ae(d.lastPostAt||d.createdAt))}">${O(d.lastPostAt||d.createdAt)}</time></p></a>`).join(""):"<p>\u6682\u65E0\u4E3B\u9898</p>"}</div>`;else if(b==="comments")z=`<div class="discussion-wrapper">${u.length?u.map(d=>`<a class="discussion-item" href="/t/${d.topicId||0}"><p>${m(d.excerpt||d.rawBody||d.body||"")}</p><p><time title="${I(d.createdAt)}" datetime="${m(ae(d.createdAt))}">${O(d.createdAt)}</time></p></a>`).join(""):"<p>\u6682\u65E0\u8BC4\u8BBA</p>"}</div>`;else{const d=[`<div class="card-item">${x("stopwatch-start")}<div class="name">\u52A0\u5165\u5929\u6570</div><div class="value">${M}</div></div>`,`<div class="card-item">${x("level")}<div class="name">\u7B49\u7EA7</div><div class="value">${E}</div></div>`,`<div class="card-item">${x("chicken-leg")}<div class="name">\u9E21\u817F\u6570\u76EE</div><div class="value">${Number(s.coins||0)}</div></div>`,L("edit","\u4E3B\u9898\u5E16\u6570",Number(s.topicCount||p.length),"#/discussions"),L("comments-6ncdh3ka","\u8BC4\u8BBA\u6570\u76EE",Number(s.postCount||0),"#/comments")].join(""),$=s.bio?`<p>${m(s.bio)}</p>`:"";z=`<div class="hr"></div><div class="card-block">${d}</div><div class="readme post-content"><div>${$||"<p></p>"}</div></div>`}const w=m(q(s)),l=s.role==="admin"?'<span class="MItem role-tag role-admin">\u7BA1\u7406</span>':"",f=`<div class="nsk-container">
      <div class="head-container">
        ${ne(s,"avatar")}
        <div class="word"><h1 class="username">${w} ${l}</h1><p>${m(s.bio||"")}</p></div>
      </div>
      <div class="selector">${h("general","\u6982\u51B5")}${h("discussions","\u4E3B\u9898\u5E16")}${h("comments","\u8BC4\u8BBA")}${z}</div>
    </div>`;F([Y,G(o,c,e,n),`<section id="nsk-frame" data-nsk><div id="nsk-frame-block"></div>${f}</section>`,ee(),Q(),n?X(o,r,c,e):""]),te(o);const g=()=>me();window.addEventListener("hashchange",g),K.push(()=>window.removeEventListener("hashchange",g)),document.title=w+" - "+(o.name||"\u6F6E\u6C50 Tide")}async function at(e,t){const[o,r,a]=await Promise.all([j("/site"),j("/auth/me").catch(()=>null),j("/categories")]);if(t!==H)return;const i=a.items||[];J=i;const c=W();if(_=c,e.type==="login"){F([Y,G(o,i,e,c),`<section id="nsk-frame" data-nsk><div id="nsk-body" class="nsk-container">
          ${ce(i,e)}
          <div id="nsk-body-left"><div id="nsk-body-left-block"><div id="login-panel">
        <form class="pure-form pure-form-stacked" data-nsk-login>
          <fieldset>
            <legend>\u767B\u5F55</legend>
            <label for="stacked-email">\u7528\u6237\u540D/\u90AE\u7BB1</label>
            <input type="text" id="stacked-email" name="identity" placeholder="Email" autocomplete="username">
            <label for="stacked-password">\u5BC6\u7801</label>
            <input type="password" id="stacked-password" name="password" placeholder="Password" autocomplete="current-password">
            <div class="nsk-form-error" data-nsk-auth-error style="display:none"></div>
            <div class="login-btn-group"><button type="submit" class="pure-button"> \u767B\u5F55 </button><span><a href="/forgot-password" style="margin-right: 8px;">\u90AE\u7BB1\u52A8\u6001\u9A8C\u8BC1</a><a href="/login" style="margin-right: 8px;" data-nsk-sms>\u77ED\u4FE1\u52A8\u6001\u9A8C\u8BC1</a></span></div>
          </fieldset>
        </form>
      </div></div></div>
          <div id="nsk-right-panel-container">${pe(o,r,i,[])}</div>
        </div></section>`,ee(),Q(),c?X(o,r,i,e):""]),te(o),Te(),document.title=(o.name||"\u6F6E\u6C50 Tide")+"-\u767B\u5F55";return}document.body.classList.remove("bg1"),document.body.classList.add("bg2"),F([Y,G(o,i,e,c),`<section id="nsk-frame" data-nsk><div id="nsk-frame-block"><div id="register" class="nsk-container">
      <h1>\u6CE8\u518C</h1>
      <form class="pure-form" data-nsk-register>
        <fieldset>
          <legend>\u7528\u6237\u540D</legend>
          <input id="stacked-username" type="text" autocomplete="username">
          <span class="pure-form-message"> \u7528\u6237\u540D\u957F\u5EA6\u8303\u56F4\u5728 2-24 \u4E2A\u5B57\u7B26\u5185\uFF0C\u4E14\u53EA\u80FD\u5305\u542B\u4E2D\u6587\u3001\u82F1\u6587\u3001\u6570\u5B57\u548C "-" </span>
        </fieldset>
        <fieldset>
          <legend>\u5BC6\u7801</legend>
          <input id="stacked-password" type="password" autocomplete="new-password">
          <span class="pure-form-message"> \u5BC6\u7801\u81F3\u5C11 8 \u4F4D </span>
          <label for="password-reinput">\u786E\u8BA4\u5BC6\u7801</label>
          <input id="password-reinput" type="password" autocomplete="new-password">
        </fieldset>
        <fieldset>
          <legend>\u9009\u62E9\u8054\u7CFB\u65B9\u5F0F</legend>
          <div class="contact-methods">
            <label class="pure-radio"><input type="radio" name="contact-method" value="email" checked><span>\u90AE\u7BB1\u9A8C\u8BC1</span></label>
            <label class="pure-radio"><input type="radio" name="contact-method" value="phone"><span>\u624B\u673A\u53F7\u9A8C\u8BC1</span></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>\u90AE\u7BB1\u9A8C\u8BC1</legend>
          <input id="stacked-email" type="email" placeholder="Email" autocomplete="email">
          <span class="pure-form-message"> \u7528\u4E8E\u767B\u5F55\u3001\u627E\u56DE\u5BC6\u7801\u548C\u901A\u77E5 </span>
        </fieldset>
        <fieldset>
          <legend>\u9080\u8BF7\u7801</legend>
          <input id="invite-code" type="text" placeholder="\u53EF\u9009">
          <div class="pure-form-message"> \u9009\u586B\uFF0CTide \u5F53\u524D\u4E0D\u4F7F\u7528\u9080\u8BF7\u7801 </div>
        </fieldset>
        <fieldset>
          <legend>\u670D\u52A1\u534F\u8BAE</legend>
          <input id="agree-tos" type="checkbox">
          <label for="agree-tos"> \u540C\u610F </label>
          <a id="TermsOfService" href="/about"> \u670D\u52A1\u6761\u6B3E\u534F\u8BAE </a>
        </fieldset>
        <div class="nsk-form-error" data-nsk-auth-error style="display:none"></div>
        <button type="submit" class="btn">\u63D0\u4EA4\u6CE8\u518C</button>
      </form>
    </div></div></section>`,ee(),Q(),c?X(o,r,i,e):""]),te(o),Te(),document.title=(o.name||"\u6F6E\u6C50 Tide")+"-\u6CE8\u518C"}async function nt(e,t){const[o,r,a,i]=await Promise.all([j("/site"),j("/auth/me").catch(()=>null),j("/categories"),D("/topics/"+e.id)]);if(t!==H)return;const c=a.items||[];J=c;const n=i.topic||{},s=i.posts||[],p=14,u=Math.max(1,Math.ceil(s.length/p)),b=Math.min(Math.max(1,e.page||1),u),h=s.slice((b-1)*p,b*p),k=new Map(h.map(v=>[v.id,v])),M=new Map,E=[];for(const v of h){const S=v.parentId||0;if(S&&S!==v.id&&k.has(S)){const ie=M.get(S)||[];ie.push(v),M.set(S,ie)}else E.push(v)}const L=Le([i.topic&&i.topic.user].concat(s.map(v=>v.user))),z=W();_=z;const w=n.category||{},l=n.user||{},f=m(q(l)),g=n.pinned?' <span title="\u7F6E\u9876"><svg class="iconpark-icon pined circle-icon" style="width:15px;height:15px"><use href="#nsk-pin"></use></svg></span>':"",$=n.gated?`<div class="nsk-error">${m(n.gatedReason||"\u767B\u5F55\u540E\u53EF\u89C1\u4E3B\u9898\u5185\u5BB9")}</div>`:n.bodyHtml||`<p>${m(n.rawBody||"")}</p>`;let T="";{const v=new Date(n.createdAt||"").getTime(),S=new Date(n.updatedAt||"").getTime();isFinite(v)&&isFinite(S)&&S>v+6e4&&(T=`<span title="Edited ${I(n.updatedAt)} by ${f}" class="date-updated">edited ${O(n.updatedAt)}</span>`)}const V=`<div class="nsk-content-meta-info">
      <div class="avatar-wrapper"><a title="${f}" href="/u/${l.id||0}">${ne(l)}</a></div>
      <div>
        <div class="author-info"><a href="/u/${l.id||0}" class="author-name">${f}</a><span class="is-poster role-tag nsk-badge">\u697C\u4E3B</span>${l.role==="admin"?'<span class="role-tag role-admin nsk-badge">\u7BA1\u7406\u5458</span>':""}</div>
        <div class="content-info"><span class="date-created"><time title="${I(n.createdAt)}" datetime="${m(ae(n.createdAt))}">${O(n.createdAt)}</time></span>${T} <span class="content-category"> in <a href="/c/${encodeURIComponent(w.slug||"")}">${m(w.name||"")}</a></span></div>
      </div>
      <div class="floor-link-wrapper"><a href="#0" class="floor-link">#0</a></div>
    </div>`,U=`<div class="nsk-post-wrapper"><div class="nsk-post">
      <div class="post-title"><h1><a href="/t/${n.id}" class="post-title-link">${m(n.title||"")}</a>${g}</h1></div>
      <div id="0" data-comment-id="${n.id}" class="content-item" style="position: relative;">
        ${V}
        <article class="post-content">${$}</article>
        <div class="topic-warning"></div>
        ${qe(n.id,"topic",i.liked,n.likeCount,!!i.bookmarked)}
      </div>
      <div class="comment-container">
        ${s.length>0&&u>1?`<div style="padding: 2px 0; display: flex; justify-content: flex-end;">${ue(e,u,b,"post-top-pager",v=>"/t/"+n.id+(v>1?"?page="+v:""))}</div>`:""}
        <ul class="comments">
        ${(()=>{const v=new Set,S=(y,we)=>{if(!y||v.has(y.id)||we>6)return"";v.add(y.id);const be=y.user||{},pt=be.id&&be.id===n.userId?'<span class="is-poster role-tag nsk-badge">\u697C\u4E3B</span>':"",ut=ot(be,y.createdAt,y.floor,pt,y.updatedAt),mt=qe(y.id,"post",!!(i.likedPosts||[]).includes(y.id),y.likeCount,void 0,q(be));let oe=String(y.bodyHtml||"");if(y.replyTo&&!oe.includes("@"+q(y.replyTo))){const N=s.find(se=>se.id===(y.parentId||y.replyToId));let Be="";if(N&&N.floor){const se=s.findIndex(ft=>ft.id===N.id),Ne=Math.floor(se/p)+1;Be=` <a href="${"/t/"+n.id+(Ne>1?"?page="+Ne:"")+"#"+N.floor}">#${N.floor}</a>`}const He=`<a href="/u/${y.replyTo.id}">@${m(q(y.replyTo))}</a>${Be}<br>`;oe=/^<p[\s>]/i.test(oe)?oe.replace(/^<p([^>]*)>/i,se=>se+He):`<p>${He}</p>${oe}`}const Ie=(M.get(y.id)||[]).filter(N=>!v.has(N.id)),bt=Ie.length?`<ul class="nsk-children">${Ie.map(N=>S(N,we+1)).join("")}</ul>`:"";return`<li data-comment-id="${y.id}" id="${y.floor}" class="content-item${we?" nsk-comment-child":""}">${ut}<article class="post-content">${oe}</article><div class="topic-warning"></div>${mt}${bt}</li>`};let ie=E.map(y=>S(y,0)).join("");for(const y of h)v.has(y.id)||(ie+=S(y,0));return ie})()}
      </ul>
      ${s.length===0?'<div class="nsk-empty">\u8FD8\u6CA1\u6709\u8BC4\u8BBA</div>':""}
      ${s.length>0&&u>1?`<div style="padding: 2px 0; display: flex; justify-content: flex-end;">${ue(e,u,b,"post-bottom-pager",v=>"/t/"+n.id+(v>1?"?page="+v:""))}</div>`:""}
      ${r?`<form class="md-editor" data-nsk-reply-form data-topic="${n.id}">
        <div class="tab-select">\u8BC4\u8BBA</div>
        <div class="nsk-reply-target" data-nsk-reply-target style="display:none"><span>\u56DE\u590D <b data-nsk-reply-target-name></b></span><button type="button" data-nsk-reply-cancel aria-label="\u53D6\u6D88\u56DE\u590D">\xD7</button></div>
        <div class="mde-toolbar"><span class="toolbar-item" data-md="bold" title="\u52A0\u7C97">B</span><span class="toolbar-item" data-md="italic" title="\u659C\u4F53">I</span><span class="toolbar-item" data-md="strike" title="\u5220\u9664\u7EBF">S</span><span class="sep"></span><span class="toolbar-item" data-md="link" title="\u94FE\u63A5">\u94FE\u63A5</span><span class="toolbar-item" data-md="image" title="\u56FE\u7247">\u56FE\u7247</span><span class="sep"></span><span class="toolbar-item" data-md="code" title="\u4EE3\u7801">\u4EE3\u7801</span><span class="toolbar-item" data-md="quote" title="\u5F15\u7528">\u5F15\u7528</span><span class="toolbar-item" data-md="list" title="\u5217\u8868">\u5217\u8868</span></div>
        <div class="content-area"><textarea id="markdown-input" name="body" placeholder="\u5199\u4E0B\u4F60\u7684\u56DE\u590D..." required></textarea></div>
        <div class="topic-select"><label>\u652F\u6301 Markdown</label><button class="submit btn" type="submit">\u53D1\u8868\u8BC4\u8BBA</button></div>
      </form>`:'<div class="login-notes" style="padding:5px;"><a href="/login" style="color:#2ea44f">\u767B\u5F55</a> \u6216\u8005 <a href="/register" style="color:#2ea44f">\u6CE8\u518C</a> \u540E\u8BC4\u8BBA.</div>'}
      </div>
    </div></div>`;F([Y,G(o,c,e,z),`<section id="nsk-frame" data-nsk><div id="nsk-body" class="nsk-container">
        ${ce(c,e)}
        <div id="nsk-body-left">${U}</div>
        <div id="nsk-right-panel-container">${pe(o,r,c,L)}</div>
      </div></section>`,ee(),Q(),z?X(o,r,c,e):""]),te(o),it(n),document.title=(n.title?n.title+" - ":"")+(o.name||"\u6F6E\u6C50 Tide")}function Ae(e){const t=e.querySelector("textarea");if(!t)return;const o=r=>{const a=t.selectionStart||0,i=t.selectionEnd||0,n=(t.value||"").slice(a,i)||"\u6587\u5B57",s=(p,u)=>{t.setRangeText(p+n+u,a,i,"end")};r==="bold"?s("**","**"):r==="italic"?s("*","*"):r==="strike"?s("~~","~~"):r==="code"?s("`","`"):r==="link"?s("[","](https://)"):r==="image"?s("![","](https://)"):r==="quote"?s("> ",""):r==="list"&&s("- ",""),t.focus(),t.dispatchEvent(new Event("input",{bubbles:!0}))};C(".toolbar-item",e).forEach(r=>r.addEventListener("click",()=>o(r.dataset.md||"")))}function it(e){C("[data-nsk-like]").forEach(a=>a.addEventListener("click",async()=>{const i=a.dataset.nskLike,c=a.dataset.nskLikeKind,n=c==="topic"?`/topics/${i}/like`:`/posts/${i}/like`;try{const s=await D(n);a.classList.toggle("clicked",!!s.liked);const p=a.querySelector("span");p&&(p.textContent=String(s.likeCount))}catch(s){alert(s.message||"\u64CD\u4F5C\u5931\u8D25")}})),C("[data-nsk-reply-to]").forEach(a=>a.addEventListener("click",()=>{const i=R("[data-nsk-reply-form]");if(!i){ze("\u767B\u5F55\u540E\u5373\u53EF\u56DE\u590D");return}i.dataset.parentId=a.dataset.nskReplyTo||"";const c=i.querySelector("[data-nsk-reply-target]"),n=a.dataset.nskReplyName||"\u8BC4\u8BBA";if(c){const p=c.querySelector("[data-nsk-reply-target-name]");p&&(p.textContent="@"+n),c.style.display="flex"}const s=i.querySelector("textarea");s&&(s.placeholder="\u56DE\u590D @"+n),i.scrollIntoView({behavior:"smooth",block:"center"}),setTimeout(()=>{s&&s.focus()},260)}));const t=R("[data-nsk-reply-cancel]");t&&t.addEventListener("click",()=>{const a=document.querySelector("[data-nsk-reply-form]");if(!a)return;a.dataset.parentId="";const i=a.querySelector("[data-nsk-reply-target]");i&&(i.style.display="none");const c=a.querySelector("textarea");c&&(c.placeholder="\u5199\u4E0B\u4F60\u7684\u56DE\u590D...")});const o=R("[data-nsk-bookmark]");o&&o.addEventListener("click",async()=>{try{const a=await D(`/topics/${o.dataset.nskBookmark}/bookmark`);o.classList.toggle("clicked",!!a.bookmarked);const i=o.querySelector("span");i&&(i.textContent=a.bookmarked?"1":"0")}catch(a){alert(a.message||"\u64CD\u4F5C\u5931\u8D25")}});const r=R("[data-nsk-reply-form]");r&&Ae(r),r&&r.addEventListener("submit",async a=>{a.preventDefault();const i=r.querySelector("textarea"),c=i?i.value.trim():"";if(!c)return;const n=r.querySelector("button");n&&(n.disabled=!0);try{const s=await fetch(`/api/topics/${r.dataset.topic}/posts`,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({body:c,parentId:Number(r.dataset.parentId||0)})}),p=await s.json().catch(()=>null);if(!s.ok||!p||p.ok===!1)throw new Error(p&&p.error||"\u56DE\u590D\u5931\u8D25");location.reload()}catch(s){n&&(n.disabled=!1),alert(s.message||"\u56DE\u590D\u5931\u8D25")}})}function st(){return'<div class="mde-toolbar"><span class="toolbar-item" data-md="bold" title="\u52A0\u7C97">B</span><span class="toolbar-item" data-md="italic" title="\u659C\u4F53">I</span><span class="toolbar-item" data-md="strike" title="\u5220\u9664\u7EBF">S</span><span class="sep"></span><span class="toolbar-item" data-md="link" title="\u94FE\u63A5">\u94FE\u63A5</span><span class="toolbar-item" data-md="image" title="\u56FE\u7247">\u56FE\u7247</span><span class="sep"></span><span class="toolbar-item" data-md="code" title="\u4EE3\u7801">\u4EE3\u7801</span><span class="toolbar-item" data-md="quote" title="\u5F15\u7528">\u5F15\u7528</span><span class="toolbar-item" data-md="list" title="\u5217\u8868">\u5217\u8868</span></div>'}async function lt(e,t){const[o,r,a]=await Promise.all([j("/site"),j("/auth/me").catch(()=>null),j("/categories")]);if(t!==H)return;if(!r){Z("/login?next="+encodeURIComponent(location.pathname+location.search));return}const i=a.items||[];J=i;const c=W();_=c;const n=e.category||"",s=i.map(b=>`<option value="${b.id}"${b.slug===n?" selected":""}>${m(b.name)}</option>`).join(""),p=`<div class="md-editor nsk-compose">
      <form data-nsk-compose>
        <div class="title-input"><input id="mde-title" name="title" type="text" maxlength="120" placeholder="\u6807\u9898" autocomplete="off"></div>
        <div class="tab-select">\u53D1\u5E03\u65B0\u4E3B\u9898</div>
        ${st()}
        <div class="content-area"><textarea id="markdown-input" name="body" placeholder="\u5199\u4E0B\u4F60\u7684\u5185\u5BB9\uFF0C\u652F\u6301 Markdown..." required></textarea></div>
        <div class="nsk-compose-options">
          <label for="compose-category">\u7248\u5757</label><select id="compose-category">${s}</select>
          <label for="compose-tags">\u6807\u7B7E</label><input id="compose-tags" type="text" placeholder="\u7528\u9017\u53F7\u5206\u9694">
        </div>
        <div class="nsk-form-error" data-nsk-compose-error style="display:none"></div>
        <div class="topic-select"><span>\u652F\u6301 Markdown \xB7 Ctrl+Enter \u5FEB\u901F\u53D1\u5E03</span><button class="submit btn" type="submit">\u53D1\u5E03</button></div>
      </form>
    </div>`;F([Y,G(o,i,e,c),`<section id="nsk-frame" data-nsk><div id="nsk-body" class="nsk-container">
        ${ce(i,e)}
        <div id="nsk-body-left">${p}</div>
        <div id="nsk-right-panel-container">${pe(o,r,i,[])}</div>
      </div></section>`,ee(),Q(),c?X(o,r,i,e):""]),te(o);const u=R("[data-nsk-compose]");if(u){Ae(u);const b=h=>{const k=u.querySelector("[data-nsk-compose-error]");k&&(k.textContent=h,k.style.display=h?"block":"none")};u.addEventListener("submit",async h=>{h.preventDefault();const k=(u.querySelector("#mde-title").value||"").trim(),M=(u.querySelector("#markdown-input").value||"").trim(),E=Number(u.querySelector("#compose-category").value||0),L=(u.querySelector("#compose-tags").value||"").split(/[,，\s]+/).map(w=>w.trim()).filter(Boolean);if(k.length<2||k.length>120){b("\u6807\u9898\u9700\u4E3A 2-120 \u5B57");return}if(!E){b("\u8BF7\u9009\u62E9\u7248\u5757");return}if(!M){b("\u8BF7\u586B\u5199\u6B63\u6587");return}const z=u.querySelector("button[type=submit]");z&&(z.disabled=!0);try{const w=await fetch("/api/topics",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({categoryId:E,title:k,body:M,tags:L,visibility:"public",payCoins:0,captchaToken:""})}),l=await w.json().catch(()=>null);if(!w.ok||!l||l.ok===!1)throw new Error(l&&l.error||"\u53D1\u5E03\u5931\u8D25");const f=l.data&&l.data.id;Z(f?"/t/"+f:"/")}catch(w){b(w.message||"\u53D1\u5E03\u5931\u8D25"),z&&(z.disabled=!1)}})}document.title="\u53D1\u5E03\u65B0\u5E16 - "+(o.name||"\u6F6E\u6C50 Tide")}async function me(){const e=++H,t=je();if(!t){ye();return}document.documentElement.classList.remove("nsk-fallback"),Ve(),document.body.classList.add("nsk-live","bg1"),Ee();try{t.type==="list"?await tt(t,e):t.type==="topic"?await nt(t,e):t.type==="login"||t.type==="register"?await at(t,e):t.type==="profile"?await rt(t,e):t.type==="compose"&&await lt(t,e)}catch(o){e===H&&et(o.message||"\u9875\u9762\u52A0\u8F7D\u5931\u8D25")}}async function dt(e){if(!je()){ye();return}await me()}function ct(){ye()}window.addEventListener("popstate",()=>{setTimeout(me,0)}),window.addEventListener("resize",()=>{clearTimeout($e),$e=setTimeout(()=>{document.body.classList.contains("nsk-live")&&W()!==_&&me()},200)}),window.TideTheme={mount:dt,unmount:ct,__ns:_e}})();})();
