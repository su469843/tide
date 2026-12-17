(() => {
  "use strict";
  const NS_CSS = "@charset \"UTF-8\";@keyframes scale-fade{0%{opacity:0;transform:scale(.8) rotateX(-40deg)}50%{opacity:1}70%{transform:scale(1.05) rotateX(0)}to{transform:scale(1) rotateX(0)}}.msc-confirm--animate{transform-origin:bottom center;animation:scale-fade .3s forwards cubic-bezier(.8,.02,.45,.91)}.msc-confirm{display:none;color:var(--text-color);-webkit-font-smoothing:antialiased;position:fixed;z-index:10020;top:0;left:0;width:100%;height:100%}.msc-overlay{position:fixed;top:0;height:100%;width:100%;opacity:.9;left:0;background-color:var(--bg-main-color);z-index:10020}.msc-confirm button{background:none;border:none;cursor:pointer;transition:all .2s ease-in}.msc-confirm button:focus{outline:none}.msc-close{position:absolute;top:0;right:0;width:40px;height:40px;border-radius:20px;font-size:1.2em;text-align:center;vertical-align:middle}.msc-close:hover{background:var(--bg-main-color)}.msc-content{position:relative;z-index:10021;background:var(--bg-main-color);opacity:1;max-width:480px;margin:10% auto;padding:40px;text-align:center}@media(max-width:600px){.msc-content{padding:10px 0}}.msc-title{font-size:2em;line-height:1.3;margin:0 0 .1em}.msc-body{font-size:1.2em;margin-bottom:1em;color:666}.msc-body p{margin:0 0 10px}.msc-input{box-sizing:border-box;width:100%;height:38px;font-size:14px;text-align:center;letter-spacing:.02em;font-weight:400;font-style:normal;font-family:Lucida Grande,Lucida Sans Unicode,Lucida Sans,Geneva,Verdana,sans-serif;border:none;border-bottom:1px solid rgba(0,0,0,.15);padding:0 15px}.msc-input:focus{outline:none;border-color:#0f985a}.msc-action button{border:1px solid #ccc;padding:10px 20px;border-radius:25px;min-width:80px;background:var(--bg-main-color)}.msc-action button:focus{outline:none}.msc-ok{margin-right:10px}button.msc-ok:hover,button.msc-ok:focus{border:1px solid #0F985A;color:#0f985a}button.msc-cancel:hover,button.msc-cancel:focus{border:1px solid var(--text-color);color:var(--text-color)}.msc-sub{white-space:pre-line}:root{--dark-color: #333;--fade-color: #555;--gray-color: #888;--main-color: #2ea44f;--sub-color: #45ca6b;--text-color: #333;--link-color: #555;--link-hover-color: #333;--bg-main-color: #fff;--bg-sub-color: #fbfbfb;--glass-color: rgba(0, 0, 0, .05)}a,abbr,acronym,address,applet,big,caption,cite,dd,del,dfn,div,dl,dt,em,fieldset,font,form,html,iframe,img,ins,kbd,label,legend,li,object,ol,q,s,samp,small,span,strike,sub,sup,table,tbody,td,tfoot,th,thead,tr,tt,ul,var{margin:0;padding:0;border:0;outline:0;vertical-align:baseline;font-size:inherit}@font-face{font-family:EmojiSubset;src:local(\"Segoe UI Emoji\"),url(../static/font/emoji-subset.woff2) format(\"woff2\");unicode-range:U+1F30C,U+1F4AB,U+2728}body{border:0;margin:0;color:var(--text-color);font-family:-apple-system,BlinkMacSystemFont,Helvetica Neue,PingFang SC,Microsoft YaHei,Source Han Sans SC,Noto Sans CJK SC,WenQuanYi Micro Hei,sans-serif;font-size:small;line-height:1.5em;background-color:#fff}@media screen and (max-width:500px){body{-webkit-text-size-adjust:100%}}.emoji{font-family:EmojiSubset,-apple-system,BlinkMacSystemFont,Helvetica Neue,PingFang SC,Microsoft YaHei,Source Han Sans SC,Noto Sans CJK SC,WenQuanYi Micro Hei,sans-serif}a{text-decoration:none;color:var(--link-color)}a:hover{color:var(--link-hover-color)}ol,ul{list-style:none}input,textarea{outline:none}textarea{line-height:128%}table{border-collapse:separate;border-spacing:0}blockquote,h1,h2,h3,h5,h6,p{padding:0;border:0}blockquote,p{font-family:inherit}blockquote,body,code,h1,h2,h3,h4,h5,h6,p,pre{outline:0;font-style:inherit;vertical-align:baseline}blockquote,code,p,pre{font-size:100%}blockquote,code,p,pre{font-weight:inherit}body,code{margin:0}blockquote:after,blockquote:before,q:after,q:before{content:\"\"}blockquote,q{quotes:\"\" \"\"}[disabled]{opacity:.5;pointer-events:none}p{margin:5px 0}select{font-family:arial;font-size:14px;color:#222;margin:0;padding:3px}h1,h2,h3,h4,h5,h6{font-weight:700;margin:5px 0}h2{font-size:120%}h3,h4{font-size:110%}h5{font-size:100%}@media screen and (max-width:500px){html{width:100%}}.bg1{background-color:#fffcf8}@media screen and (max-width:500px){.bg1{background-color:#f8f8f8}}@media only screen and (min-width:500px){.bg1{transition:background-color 1s;transition:background-image 1s;background-image:linear-gradient(#d4d4d4 1px,transparent 1px),linear-gradient(to right,#d4d4d4 1px,transparent 1px);background-size:32px 32px}.bg2{background-color:#fff;transition:background-color 1s;transition:background-image 1s;background:linear-gradient(135deg,rgba(207,207,207,.333) 25%,transparent 25%) -40px 0px / 80px 80px,linear-gradient(225deg,#cfcfcf 25%,transparent 25%) -40px 0px / 80px 80px,linear-gradient(315deg,rgba(207,207,207,.333) 25%,transparent 25%) 0px 0px / 80px 80px,linear-gradient(45deg,#cfcfcf 25%,#f5f5f5 25%) 0px 0px / 80px 80px}.bg3{background-color:#fff;background-image:linear-gradient(135deg,#d9d9d9 25%,transparent 25%),linear-gradient(225deg,#d9d9d9 25%,transparent 25%),linear-gradient(45deg,#d9d9d9 25%,transparent 25%),linear-gradient(315deg,#d9d9d9 25%,#fefefe 25%);background-size:80px 80px;background-position:80px 0px,80px 0px,0px 0px,0px 0px;background-repeat:repeat}}.avatar-normal{height:40px;width:40px;border-radius:15%;box-shadow:0 0 3px #0000001a;display:inline-block;color:transparent}.iconpark-icon{width:12px;height:12px;vertical-align:middle}.nsk-badge{white-space:nowrap}.nsk-badge.read-only{color:#c71e1e;font-size:12px;border:1px solid;padding:0 2px}.small-margin{margin:5px 0}.nsk-container{width:1080px;box-sizing:border-box;margin:auto}@media screen and (max-width:1200px){.nsk-container{width:auto;margin:0 20px}}@media screen and (max-width:500px){.nsk-container{margin:0}}.btn{-webkit-appearance:none;-moz-appearance:none;appearance:none;background-color:#2ea44f;border:1px solid rgba(27,31,35,.15);box-shadow:#1b1f231a 0 1px;box-sizing:border-box;color:#fff;cursor:pointer;display:inline-block;font-family:-apple-system,system-ui,Segoe UI,Helvetica,Arial,sans-serif,\"Apple Color Emoji\",\"Segoe UI Emoji\";font-weight:600;line-height:20px;padding:6px 16px;position:relative;text-align:center;text-decoration:none;-moz-user-select:none;user-select:none;-webkit-user-select:none;touch-action:manipulation;vertical-align:middle;white-space:nowrap;padding:0 1rem;font-size:14px;line-height:25px;height:27px;border-radius:4px}.btn:hover{background-color:#45ca6b}.category-description{color:#555;line-height:1.5;margin-bottom:30px}.circle-icon{width:15px;height:15px;border-radius:50%;padding:1px}.pined{color:#fff;background-color:#303030}.award{color:#ef740a;position:relative;top:-1px}.pined.payed{color:#774b00;background-color:#fddea9}.loading-img{max-width:10px;max-height:10px}.logo-link:active{-webkit-tap-highlight-color:rgba(0,0,0,0)}[id$=mount]{text-align:center;line-height:80px}.skeleton{animation:loading 2s ease infinite}.avatar-normal.skeleton{animation-iteration-count:2}@keyframes loading{0%{background:#aaa;background-size:300% 100%;background-image:linear-gradient(100deg,#eee 40%,#fff,#eee 60%);background-position:100% 50%}to{background:#aaa;background-size:300% 100%;background-image:linear-gradient(100deg,#eee 40%,#fff,#eee 60%);background-position:0 50%}}@keyframes opacity{0%{opacity:1}50%{opacity:.3}to{opacity:1}}.blocked-post,.blocked-comment{display:none!important}.new-discussion{width:100%;margin-bottom:1rem}a.new-discussion{color:#fff}.grecaptcha-badge{visibility:hidden}.msc-body,.msc-ok,.msc-cancel{color:var(--text-color)}.triangle-right,.triangle-left{display:inline-block;width:0px;height:0px;border-style:solid;border-width:0 6px 10px;border-color:transparent transparent gray transparent}.triangle-right{transform:rotate(90deg)}.triangle-left{transform:rotate(270deg)}.post-content{margin-top:14px;margin-bottom:16px;font-size:14px;line-height:1.5;overflow:hidden;color:#444}.post-content i:not([class]){display:none}.post-content img{margin:1rem 2.5%;max-width:95%;box-shadow:0 0 4px #0006}.post-content img.sticker{box-shadow:none;max-width:90px;margin:0;vertical-align:middle}.post-content img[src$=noshadow]{box-shadow:none}.post-content video.sticker{vertical-align:middle}.post-content p{margin:10px 0}.post-content h2{line-height:1.5;color:#2ea44f}.post-content h2,.post-content hr{border-bottom:1px solid #e9e9e9;border-top:none}.post-content a{color:#0dbc79}.post-content h3,.post-content h4,.post-content h5,.post-content h6{line-height:1.25;color:#555a62}.post-content a,.post-content div,.post-content h1,.post-content h2,.post-content h3,.post-content h4,.post-content h5,.post-content h6,.post-content p,.post-content span,.post-content td,.post-content th{word-break:break-word;text-overflow:ellipsis}.post-content h2{font-size:17px}.post-content h3{font-size:16px}.post-content blockquote{background:#0000000d;border-left:4px solid rgba(0,0,0,.1);margin:1em;padding:1ex 10px;min-width:200px;overflow-y:auto}.post-content code,.post-content pre{border-radius:2px;background:#ffff9954;padding:4px 8px;font-family:monospace;overflow:auto;border:1px solid #eec}.post-content pre>code{background-color:unset}.post-content code{white-space:pre-wrap}.post-content pre,.post-content pre code{white-space:pre}.post-content pre{margin:1em 0;box-sizing:border-box;max-width:724px}.post-content pre code{border:0;padding:0}.post-content ol,.post-content ul{margin:1em 0 1em 2em}.post-content ol li,.post-content ol ol ol ol li,.post-content ol ol ol ol ol ol ol li{list-style:decimal!important}.post-content ol ol li,.post-content ol ol ol ol ol li{list-style:lower-alpha!important}.post-content ol ol ol li,.post-content ol ol ol ol ol ol li{list-style:lower-roman!important}.post-content ol ol,.post-content ol ul,.post-content ul ol,.post-content ul ul{margin:0 0 0 1em}.post-content ul li{list-style:none!important;position:relative}.post-content ul li:before{content:\"•\";font-family:arial,serif!important;position:absolute;left:-1em}.post-content li,.post-content.post-content ul li{margin:5px 0}.post-content table{max-width:100%;border-collapse:unset;margin-bottom:18px;overflow:hidden;font-size:13px;background:#f2f6fc;border:1px solid #dcdcdc;border-radius:4px;border-spacing:0;box-sizing:border-box;outline:0;text-align:center}.post-content table thead th{font-weight:500;background:#ebeef5}.post-content table td,.post-content table th{padding:8px;border-right:1px solid #dcdcdc;border-bottom:1px solid #dcdcdc}.post-content>div{padding:3px}.post-content .img-loading,.post-content .img-error{min-width:80px;min-height:60px}.post-content .img-error{background-image:url(/static/image/img-load-error.svg),linear-gradient(45deg,#ccc 25%,transparent 25%),linear-gradient(-45deg,#ccc 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ccc 75%),linear-gradient(-45deg,transparent 75%,#ccc 75%);background-size:contain,20px 20px,20px 20px,20px 20px,20px 20px;background-repeat:no-repeat,repeat,repeat,repeat,repeat;background-position:center,0 0,0 10px,10px -10px,-10px 0px}.post-content a[href^=\"/member?t=\"]{color:#0f8055;font-style:italic}.dark-layout .post-content a[href^=\"/member?t=\"]{color:#1c9165}.dark-layout .post-content details{background:#3b3b3b}.post-content details{background:#f9fafe;border-radius:16px;padding:1em 2em;margin:1em 0}.post-content summary{cursor:pointer;padding:0;position:relative}.dark-layout .post-content details[open]>summary{border-bottom:1px solid #2a2b2d}.post-content details[open]>summary{border-bottom:1px solid #e3e8f4;padding:0 0 1em;margin:0 0 1em}.post-content .card{border-radius:16px;padding:1em 2em;margin:1em 0}.post-content .card.note{background-color:#d5f0c3}.dark-layout .post-content .card.note{background-color:#d5f0c343}.post-content .card.warning{background-color:#ffbab5}.dark-layout .post-content .card.warning{background-color:#ffbab543}.post-content .card.info{background-color:#c6e3ff}.dark-layout .post-content .card.info{background-color:#c6e3ff43}.post-content .card.draft{background-color:#ebbfeb}.dark-layout .post-content .card.draft{background-color:#ebbfeb43}td,th{vertical-align:middle}.dark-layout pre code.hljs{display:block;overflow-x:auto;padding:1em}.dark-layout code.hljs{padding:3px 5px}.dark-layout .hljs{color:#abb2bf;background:#282c34}.dark-layout .hljs-comment,.dark-layout .hljs-quote{color:#5c6370;font-style:italic}.dark-layout .hljs-doctag,.dark-layout .hljs-keyword,.dark-layout .hljs-formula{color:#c678dd}.dark-layout .hljs-section,.dark-layout .hljs-name,.dark-layout .hljs-selector-tag,.dark-layout .hljs-deletion,.dark-layout .hljs-subst{color:#e06c75}.dark-layout .hljs-literal{color:#56b6c2}.dark-layout .hljs-string,.dark-layout .hljs-regexp,.dark-layout .hljs-addition,.dark-layout .hljs-attribute,.dark-layout .hljs-meta .hljs-string{color:#98c379}.dark-layout .hljs-attr,.dark-layout .hljs-variable,.dark-layout .hljs-template-variable,.dark-layout .hljs-type,.dark-layout .hljs-selector-class,.dark-layout .hljs-selector-attr,.dark-layout .hljs-selector-pseudo,.dark-layout .hljs-number{color:#d19a66}.dark-layout .hljs-symbol,.dark-layout .hljs-bullet,.dark-layout .hljs-link,.dark-layout .hljs-meta,.dark-layout .hljs-selector-id,.dark-layout .hljs-title{color:#61aeee}.dark-layout .hljs-built_in,.dark-layout .hljs-title.class_,.dark-layout .hljs-class .hljs-title{color:#e6c07b}.dark-layout .hljs-emphasis{font-style:italic}.dark-layout .hljs-strong{font-weight:700}.dark-layout .hljs-link{text-decoration:underline}pre code.hljs{display:block;overflow-x:auto;padding:1em}code.hljs{padding:3px 5px}.hljs{color:#383a42;background:#fafafa}.hljs-comment,.hljs-quote{color:#a0a1a7;font-style:italic}.hljs-doctag,.hljs-keyword,.hljs-formula{color:#a626a4}.hljs-section,.hljs-name,.hljs-selector-tag,.hljs-deletion,.hljs-subst{color:#e45649}.hljs-literal{color:#0184bb}.hljs-string,.hljs-regexp,.hljs-addition,.hljs-attribute,.hljs-meta .hljs-string{color:#50a14f}.hljs-attr,.hljs-variable,.hljs-template-variable,.hljs-type,.hljs-selector-class,.hljs-selector-attr,.hljs-selector-pseudo,.hljs-number{color:#986801}.hljs-symbol,.hljs-bullet,.hljs-link,.hljs-meta,.hljs-selector-id,.hljs-title{color:#4078f2}.hljs-built_in,.hljs-title.class_,.hljs-class .hljs-title{color:#c18401}.hljs-emphasis{font-style:italic}.hljs-strong{font-weight:700}.hljs-link{text-decoration:underline}pre>code{background-color:transparent!important}pre:has(>code),pre.shiki{background-color:#f6f6f7!important;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;font-family:Consolas,Monaco,Andale Mono,Ubuntu Mono,monospace;font-size:1em;text-align:left;word-spacing:normal;word-break:normal;word-wrap:normal;-moz-tab-size:4;-o-tab-size:4;tab-size:4;-webkit-hyphens:none;hyphens:none;line-height:1.4;padding:1.25rem 1.5rem!important;box-sizing:border-box;border-radius:6px;border:none!important}body.dark-layout pre:has(>code),body.dark-layout pre.shiki{background-color:#3b3b3b!important;color:#e1e1e1}.shiki>code{display:flex;flex-direction:column}.shiki>code>.line{margin:0;height:20px;display:block;line-height:20px!important}.shiki>code>.line>span{margin:0;height:20px;display:inline-block;line-height:20px!important}.code-copy-wrapper{position:relative}.code-copy-btn{position:absolute;top:8px;right:8px;z-index:2;padding:7px;border-radius:5px;border:none;background:#0000000d;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:opacity .2s ease,background .2s ease}.code-copy-btn:hover{background:#0000004d}.code-copy-btn.hover{opacity:0;pointer-events:none}.code-copy-wrapper:hover .code-copy-btn.hover{opacity:1;pointer-events:auto}.code-copy-btn.copied{background:#2ecc71}.code-copy-btn svg{width:16px;height:16px}.markdown-alert{padding:.5rem 1rem!important;border-left:.25rem solid;border-color:var(--border-color);margin-bottom:1rem;border-radius:0!important}body.dark-layout .markdown-alert{color:#eee}.markdown-alert>.markdown-alert-title{display:flex;flex-direction:row;align-items:center;font-weight:500;font-size:16px;line-height:1;color:var(--border-color);margin-bottom:16px;margin-top:8px!important}details.markdown-alert>summary.markdown-alert-title{margin-bottom:8px!important;padding-bottom:0;border-bottom:0}.markdown-alert[open]>summary{margin-bottom:16px!important}.markdown-alert>summary{display:flex;align-items:center;cursor:pointer;list-style:none}.markdown-alert>summary::-webkit-details-marker{display:none}.markdown-alert>summary:after{content:\"\";margin-left:auto;width:0;height:0;border-left:6px solid currentColor;border-top:4px solid transparent;border-bottom:4px solid transparent;transition:transform .2s ease;transform:rotate(180deg);display:none}.markdown-alert[open]>summary:after{transform:rotate(90deg)}.markdown-alert .markdown-alert-icon{margin-right:.5em;fill:var(--border-color)}.alert-expand-icon{transition:transform .2s ease;margin-left:5px}.markdown-alert[open]>summary>.alert-expand-icon{transform:rotate(90deg)}.markdown-alert.markdown-alert-note{--border-color: #0969da;background-color:#0969da0a}body.dark-layout .markdown-alert.markdown-alert-note{--border-color: #1f6feb;background-color:#1f6feb0a}.markdown-alert.markdown-alert-warning{--border-color: #9a6700;background-color:#9a67000a}body.dark-layout .markdown-alert.markdown-alert-warning{--border-color: #9e6a03;background-color:#9e6a030a}.markdown-alert.markdown-alert-important{--border-color: #8250df;background-color:#8250df0a}body.dark-layout .markdown-alert.markdown-alert-important{--border-color: #8957e5;background-color:#8957e50a}.markdown-alert.markdown-alert-caution{--border-color: #cf222e;background-color:#cf222e0a}body.dark-layout .markdown-alert.markdown-alert-caution{--border-color: #da3633;background-color:#da36330a}.markdown-alert.markdown-alert-tip{--border-color: #1a7f37;background-color:#1a7f370a}body.dark-layout .markdown-alert.markdown-alert-tip{--border-color: #238636;background-color:#2386360a}:root{--tabs-bg: #f8fafc;--tabs-border: #e5e7eb;--tab-text: #64748b;--tab-text-hover: #020817;--tab-hover-bg: #f1f5f9;--tab-active-bg: #ffffff;--tab-active-text: #020817;--body-bg: #ffffff;--body-text: #020817;--disabled-text: #94a3b8;--shadow-light: rgba(0, 0, 0, .02)}body.dark-layout{--tabs-bg: #3b3b3b;--tabs-border: #555555;--tabs-border: #2c2c2c;--tab-text: #bfbfbf;--tab-text-hover: #ffffff;--tab-hover-bg: #343434;--tab-active-bg: #2f2f2f;--tab-active-text: #ffffff;--body-bg: #2f2f2f;--body-text: #f1f1f1;--disabled-text: #8a8a8a;--shadow-light: rgba(0, 0, 0, .4)}.nsk-magic-tabs{display:flex;flex-wrap:wrap}.nsk-magic-tabs>*{order:1000}.nsk-magic-tabs>.nsk-magic-tab-title{order:1}.nsk-magic-tabs>.nsk-magic-tab-body{order:100;width:100%;box-sizing:border-box}.nsk-magic-tabs:not(.enabled)>.nsk-magic-tab-title:not(.nsk-magic-tab-title~.nsk-magic-tab-title){z-index:2;color:var(--tab-active-text);background-color:var(--tab-active-bg);border-color:var(--tabs-border);border-bottom-color:var(--body-bg);box-shadow:0 -1px 0 var(--shadow-light)}.nsk-magic-tabs.enabled>.nsk-magic-tab-title:not(.is-active)+.nsk-magic-tab-body{display:none}.nsk-magic-tabs:not(.enabled)>.nsk-magic-tab-body~.nsk-magic-tab-body{display:none}.nsk-magic-tabs>:not(.nsk-magic-tab-body):not(.nsk-magic-tab-title):before{content:\"Only tab item is allowed in tabs\";color:red!important}.nsk-magic-tabs>:not(.nsk-magic-tab-body):not(.nsk-magic-tab-title){color:transparent}.nsk-magic-tabs>:not(.nsk-magic-tab-body):not(.nsk-magic-tab-title)>*{display:none}.nsk-magic-tabs{padding:4px 4px 0;margin-bottom:-1px;background-color:var(--tabs-bg);border:1px solid var(--tabs-border);border-bottom:none;border-radius:8px 8px 0 0}.nsk-magic-tab-title{position:relative;padding:8px 10px;font-size:14px;font-weight:500;line-height:1.4;color:var(--tab-text);background-color:transparent;border:1px solid transparent;border-radius:6px 6px 0 0;cursor:pointer;-webkit-user-select:none;-moz-user-select:none;user-select:none}@media screen and (max-width:900px){.nsk-magic-tab-title{padding:6px 8px!important;font-size:12px!important}}.nsk-magic-tab-title:hover{color:var(--tab-text-hover);background-color:var(--tab-hover-bg)}.nsk-magic-tab-title.is-active{z-index:2;color:var(--tab-active-text);background-color:var(--tab-active-bg);border-color:var(--tabs-border);border-bottom-color:var(--body-bg);box-shadow:0 -1px 0 var(--shadow-light)}.nsk-magic-tab-title.is-active:hover{background-color:var(--tab-active-bg)}.nsk-magic-tab-title.is-disabled{color:var(--disabled-text);cursor:not-allowed}.nsk-magic-tab-title.is-disabled:hover{background-color:transparent;color:var(--disabled-text)}.nsk-magic-tab-title:nth-child(n+2){margin-left:2px}.nsk-magic-tab-body{position:relative;padding:16px 10px;background-color:var(--body-bg);border:1px solid var(--tabs-border);color:var(--body-text);border-radius:0 10px 10px;margin-top:-1px;font-size:14px;line-height:1.6}.nsk-magic-tab-body>p{margin-top:0}.nsk-magic-tab-body>p>img{margin:0 auto;border-radius:6px}.nsk-magic-tab-body .xterm-scrollable-element{background-color:#1d1d1d!important}.nsk-magic-tab-body .embedMode{--terminal-border-color: #1d1d1d !important}.nsk-magic-tab-body .terminal-padding{background-color:#1d1d1d!important}@media screen and (max-width:600px){.nsk-magic-tab-body .terminal-container{padding:10px!important}}header{transition:background-color .5s;box-shadow:0 0 5px #0000001a;background-color:var(--bg-main-color)}@media screen and (max-width:500px){header{background-color:unset;box-shadow:none}}header .beta-icon{position:relative;top:-14px;color:#ccc;font-size:11px;font-weight:400}header .site-title{font-family:helvetica neue,helvetica,arial,sans-serif;font-weight:700;font-size:24px;margin-right:6px}header div.color-theme-switcher{padding:0 5px;color:var(--link-hover-color);position:absolute;right:10px;cursor:pointer}header .search-box{margin-left:auto;position:relative;max-width:290px;transition:all 1s ease-in-out;flex:0 1 170px}header .search-box:hover{flex:1 1 170px}header .search-box #search-site2{width:100%;transition:all .5s ease-in-out}header .search-box input[type=text]:focus{border-color:#2ea44f}header .search-box .search-icon{position:absolute;top:7px;right:6px}header .search-box .search-hint{position:absolute;z-index:999;top:33px;left:0;width:100%;box-sizing:border-box;display:none;background-color:var(--bg-main-color);border-radius:4px;padding:5px 10px;box-shadow:#0000003d 0 3px 8px;overflow:hidden}header .search-box .search-hint a{display:block;height:30px;line-height:30px;word-break:keep-all;padding:0 5px}header .search-box .search-hint a:hover,header .search-box .search-hint .selected-search-hint{color:#2ea44f}header .search-box .search-hint a:nth-last-child(n+2){border-bottom:1px solid rgba(0,0,0,.1)}header .search-box .search-hint:has(a:hover) .selected-search-hint:not(:hover){color:unset}#nsk-head{display:flex;align-items:center}@media screen and (max-width:500px){#nsk-head{background-color:var(--bg-main-color);box-shadow:0 0 5px #0000001a}}#nsk-head .nav-menu{margin-left:0;height:40px;display:flex;align-items:center}@media screen and (max-width:500px){#nsk-head .nav-menu{height:30px}}@media screen and (max-width:500px){.nav-menu{flex:1;font-size:14px}.nav-menu .iconpark-icon{width:14px;height:14px}.nav-menu .meta-button{background-color:#000;width:30px;text-align:center;margin:0 5px 0 0}}.nav-menu li{margin:0 8px}@media screen and (max-width:500px){.nav-menu li{margin:0 5px;height:30px;line-height:30px}}.nav-menu .current-category{font-weight:700}.nav-menu .right-button-group{border-left:1px solid #333}@media screen and (max-width:500px){.nav-menu .right-button-group{margin:0;padding:0 9px;text-align:center;border-left:1px solid #cccccc}}.head-nav .dropdown>ul{position:absolute;display:none;background-color:var(--bg-main-color);border:1px solid #ccc}.head-nav .dropdown>ul li{padding:2px 4px}.head-nav .dropdown>ul li:hover{text-decoration:underline}.head-nav .dropdown:hover>ul{display:block}.mobile-nav{margin:9px 4px 0;border-radius:4px;display:flex;flex-wrap:wrap;background-color:var(--bg-main-color);box-shadow:0 0 3px #0000001a}.mobile-nav li{margin:3px 6px}.mobile-nav .current-category{font-weight:700}.site-title .title-text{font-family:ui-sans-serif,system-ui,sans-serif,\"Apple Color Emoji\",\"Segoe UI Emoji\",Segoe UI Symbol,\"Noto Color Emoji\"}@media screen and (min-width:500px){body>header{position:fixed;z-index:10;left:0;top:0;width:100%}section#nsk-frame{margin-top:40px}}#nsk-frame{margin:0 auto;width:100%;min-height:100vh;background-color:unset;box-shadow:unset;overflow:hidden;position:relative;border-radius:0}#nsk-body{padding:25px 30px;box-sizing:border-box;margin-top:15px;margin-bottom:20px;background-color:var(--bg-main-color);transition:background-color .5s;border-radius:1rem;box-shadow:#0000003d 0 3px 8px;position:relative;display:flex}@media screen and (max-width:500px){#nsk-body{padding:20px 3px;margin-left:4px;margin-right:4px;margin-top:9px;border-radius:4px;position:relative}}#nsk-body-left{flex:1;min-width:0;box-sizing:border-box;padding-right:20px}@media screen and (max-width:500px){#nsk-body-left{padding-right:0}}#nsk-body-left .post-list-controler{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}#nsk-body-left .post-list .post-list-item{padding:8px;border-bottom:1px solid rgba(0,0,0,.05);position:relative;display:flex}@media screen and (max-width:500px){#nsk-body-left .post-list .post-list-item{padding:4px 8px}}#nsk-body-left .post-list .post-list-item .post-list-content{margin-left:10px}#nsk-body-left .post-list .post-list-item .post-title{font-weight:700;font-size:14px}#nsk-body-left .post-list .post-list-item .post-info{font-size:11px;color:var(--link-color)}#nsk-body-left .post-list .post-list-item .post-info .info-item:first-child{margin-left:0}#nsk-body-left .post-list .post-list-item .post-info .info-item{margin-left:4px;margin-right:4px;white-space:nowrap}#nsk-body-left .post-list .post-list-item .post-info .info-item *{vertical-align:middle}#nsk-body-left .post-list .post-list-item .post-category{position:absolute;height:20px;line-height:20px;right:13px;bottom:8px;padding:0 4px;border:none;border-radius:2px;background:var(--bg-sub-color);color:unset;box-shadow:0 0 2px #00000080}#nsk-body-left #content{overflow:hidden;padding-top:1rem}#nsk-body-left .sorter{margin:0 8px;display:inline-flex;overflow:hidden;border-radius:3px;border:1px solid #737373;background-color:#888}#nsk-body-left .sorter>a{cursor:pointer;display:block;background-color:var(--bg-main-color);padding:0 5px}#nsk-body-left .sorter>a.selected{background-color:#888;color:var(--bg-main-color)}#nsk-body-left .post-list-item:has(.pined):has([href=\"/categories/promotion\"]){background:linear-gradient(45deg,#ff6a2a0f,#f4c7500f)}#nsk-right-panel-container{flex:0 0 260px}@media screen and (max-width:1200px){#nsk-right-panel-container{flex:0 0 200px}}@media screen and (max-width:800px){#nsk-right-panel-container{display:none}}@media screen and (min-width:1360px){#nsk-right-panel-container .category-list{display:none}}#nsk-right-panel-container .nsk-panel{border-radius:1px;color:#888;padding:6px 10px;margin:0 0 10px;box-shadow:#0000001a 0 0 5px,#0000001a 0 0 1px}#nsk-right-panel-container .nsk-panel h4{color:var(--text-color);margin:0}#nsk-right-panel-container .nsk-panel h4>*{vertical-align:middle}#nsk-right-panel-container .nsk-panel ul{padding-left:10px}#nsk-right-panel-container .nsk-panel ul li{line-height:24px;height:24px;padding-left:10px}#nsk-right-panel-container .nsk-panel ul li:nth-last-child(n+2){border-bottom:1px solid rgba(0,0,0,.06)}#nsk-right-panel-container .nsk-panel ul .iconpark-icon{margin-right:5px}.nsk-new-member-board{display:flex;flex-wrap:wrap;padding:5px 0}.nsk-new-member-board .new-member-item{width:60px;text-align:center;overflow:hidden;font-size:12px}@media screen and (max-width:1200px){.nsk-new-member-board .new-member-item{width:44px;text-align:center;overflow:hidden}}#nsk-left-panel-container{position:fixed;left:calc(50% - 710px);top:55px;width:150px}@media screen and (max-width:1360px){#nsk-left-panel-container{display:none}}#nsk-left-panel-container .category-list{width:100px;margin-left:auto;font-size:14px;background-color:var(--bg-main-color);box-shadow:2px 0 8px #00000014;border-radius:12px;overflow:hidden;transition:left .3s ease;z-index:100}#nsk-left-panel-container .category-list h4{margin:0;height:30px;line-height:30px;text-align:center;background-color:#0000000d;display:none}#nsk-left-panel-container .category-list h4 svg{width:18px;height:18px}#nsk-left-panel-container .category-list ul{text-align:center;list-style:none;margin:0}#nsk-left-panel-container .category-list li:first-child>a{padding-top:8px}#nsk-left-panel-container .category-list li:last-child>a{padding-bottom:8px}#nsk-left-panel-container .category-list a{display:flex;align-items:center;justify-content:center;padding:6px 0;color:#666;text-decoration:none;transition:background .2s,color .2s}.dark-layout #nsk-left-panel-container .category-list a{color:#999}#nsk-left-panel-container .category-list a svg{margin-right:6px}#nsk-left-panel-container .category-list a:hover,#nsk-left-panel-container .category-list .current-category a{background:#f1f3f5;color:#0dbc79}.dark-layout #nsk-left-panel-container .category-list a:hover,.dark-layout #nsk-left-panel-container .category-list .current-category a{background-color:#00000026}#nsk-left-panel-container .category-list a svg{width:16px;height:16px;fill:currentColor;vertical-align:middle}#nsk-left-panel-container .category-list li:not(.current-category){opacity:.5;transition:opacity .3s ease}#nsk-left-panel-container .category-list li:hover:not(.current-category){opacity:1}footer{width:100%;position:relative;height:auto;background-color:#333}.contain{display:flex;flex-wrap:wrap;justify-content:space-between;padding:0 20px;box-sizing:border-box}footer .col{height:auto;box-sizing:border-box;padding-bottom:20px}footer .col .group-head-link{margin:0;font-family:inherit;font-size:14px;line-height:17px;padding:20px 0 5px;color:#edd6ac;font-weight:700;text-transform:uppercase;letter-spacing:.25em}footer .col ul{list-style-type:none;margin:0;padding:0}footer .col ul li{color:#999;font-size:14px;font-family:inherit;font-weight:700;padding:5px 0;cursor:pointer;transition:.2s;-webkit-transition:.2s;-moz-transition:.2s}.social ul li{display:inline-block;padding-right:5px}footer .col ul li:hover{color:#fff;transition:.1s;-webkit-transition:.1s;-moz-transition:.1s}.clearfix{clear:both}.footer-sep{width:100%}.foot{width:100%;text-align:center;border-top:1px solid rgba(255,255,255,.1)}@media only screen and (min-width:1280px){.contain{width:1200px;margin:0 auto}}@media only screen and (max-width:1139px){.contain .social{display:block}.social .group-head-link{margin:0}}@media only screen and (max-width:950px){footer .col{width:33%}footer .col .group-head-link{font-size:14px}footer .col ul li{font-size:13px}.col.pc{display:none}}@media only screen and (max-width:500px){.head{height:30%}.rool{font-size:60px}footer .col{width:50%}footer .col .group-head-link{font-size:14px}footer .col ul li{font-size:13px}}@media only screen and (max-width:340px){footer .col{width:100%}}@keyframes drop{0%{opacity:0;transform:translateY(-80px)}to{opacity:1;transform:translateY(0)}}.nsk-pager a,.nsk-pager span{border:1px solid rgba(0,0,0,.01);margin:0 2px}.nsk-pager.pager-bottom{margin-top:10px}.nsk-pager .pager-next,.nsk-pager .pager-prev{color:#888}.nsk-pager span.pager-next,.nsk-pager span.pager-prev{cursor:not-allowed;opacity:.3}.nsk-pager .pager-next,.nsk-pager .pager-prev,.nsk-pager .pager-pos{color:#888;border-radius:3px;display:inline-block;min-width:18px;height:18px;line-height:18px;vertical-align:middle;text-align:center;box-sizing:border-box;font-family:monospace;font-size:16px}@media screen and (min-width:500px){.nsk-pager .pager-next:hover,.nsk-pager .pager-prev:hover,.nsk-pager .pager-pos:hover{background-color:#0000001a}.dark-layout .nsk-pager .pager-next:hover,.dark-layout .nsk-pager .pager-prev:hover,.dark-layout .nsk-pager .pager-pos:hover{background-color:#ffffff1a}}.nsk-pager .pager-pos.pager-cur{cursor:not-allowed;background-color:var(--bg-sub-color)!important;color:#888;box-shadow:#0000001f 0 1px 3px,#0000003d 0 1px 2px,#1b1f2326 0 0 0 1px}.nsk-pager .ellipsis{font-family:Arial,Helvetica,sans-serif}.role-tag{margin-left:4px;margin-right:4px;padding:0 3px;border:1px solid var(--text-color);color:var(--text-color);border-radius:3px;font-family:-apple-system,BlinkMacSystemFont,Helvetica Neue,PingFang SC,Microsoft YaHei,Source Han Sans SC,Noto Sans CJK SC,WenQuanYi Micro Hei,sans-serif}.role-tag.role-admin{color:#fafafa;background-color:#2ea44f;border:1px solid #2ea44f}.role-tag.role-dev{background:linear-gradient(45deg,#ef00ff,#001fff);border:1px solid #920f9b;color:#fafafa}.role-tag.role-creater{color:#fafafa;background-color:#222;border:1px solid #222}.role-tag.role-provider,.role-tag.role-ai-service,.role-tag.role-isp-service{color:#c05621;background-color:#fbd38d;border:1px solid #fbd38d}.role-tag.role-agency{border:#bb551d 1px solid;background-color:#bb551d;color:#fff}.role-tag.role-partner{background-color:#338fc6;border-color:#338fc6;color:#fff}.role-tag.role-channel-owner,.role-tag.role-blog-owner{color:#fff;background-color:#00a7ff;border:1px solid #00a7ff}.role-tag.role-fraud,.role-tag.role-banned,.role-tag.role-suspend{border:1px solid #d74c4c;color:#d74c4c}.role-tag.role-arrange{background-color:#4158d0;background-image:linear-gradient(43deg,#4158d0,#c850c0 46%,#ffcc70);border:1px solid #FFCC70;color:#fff}.role-partner{background-color:#338fc6;border-color:#338fc6;color:#fff}.role-recycler{display:inline-block;border-radius:25px;font-weight:700;color:#fff;border:none}.role-recycler{position:relative;padding-left:26px;padding-right:10px;background:linear-gradient(135deg,#3e4e3e,#2f3a2f)}.role-recycler span:before{content:\"♻\";position:absolute;left:6px;top:50%;transform:translateY(-55%);font-size:16px;color:#76ff03;opacity:.7;vertical-align:middle}.provider-grid-container{display:flex;flex-wrap:wrap;align-items:center;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}.provider-grid-container .provider{height:100px;width:20%;box-sizing:border-box;padding:0 10px;margin-bottom:20px;display:flex;align-items:center;justify-content:center;border-right:1px solid rgba(0,0,0,.3);transition:all .5s;background-color:#0000001a}.provider-grid-container .provider:nth-child(5n){border-right:none}.provider-grid-container .provider:hover{background-color:#0003}@media screen and (max-width:500px){.provider-grid-container .provider{width:33.3%}.provider-grid-container .provider:nth-child(3n){border-right:none}.provider-grid-container .provider:nth-child(5n){border-right:1px solid rgba(0,0,0,.3)}}.nsk-post-wrapper .content-item{border-bottom:1px solid rgba(0,0,0,.05);padding:8px;position:relative}.nsk-post-wrapper .floor-link-wrapper{position:absolute;right:0}@media screen and (max-width:500px){.nsk-post-wrapper .floor-link{right:5px}}.nsk-post-wrapper .pined-comment-badge{width:16px;height:16px;border-radius:50%;background-color:#2ea44f;color:#fff;padding:3px;box-shadow:2px 2px 3px #18441473;vertical-align:-5px}.nsk-post-wrapper .hot-badge{display:inline-block;vertical-align:middle;width:30px;height:30px;overflow:visible;background-image:url(/static/image/hot.svg);background-size:contain;background-repeat:no-repeat}.nsk-post-wrapper .award-corner .corner-triangle{position:absolute;left:0;top:0;width:45px;height:45px;background-color:#efb20a;background:linear-gradient(#ffa001,#ff0);clip-path:polygon(100% 0,0 0,0 100%)}@media screen and (max-width:500px){.nsk-post-wrapper .award-corner .corner-triangle{width:30px;height:30px}}.nsk-post-wrapper .award-corner svg{position:absolute;left:5px;top:5px}.nsk-post .post-title h1{margin:0 0 10px;padding:0 8px;font-size:18px}.nsk-post .post-title h1>*{vertical-align:middle}.nsk-post .post-title-link{color:var(--text-color)}.nsk-post .post-title-link:hover{color:var(--link-color)}.nsk-content-meta-info{display:flex}.nsk-content-meta-info .avatar-wrapper{margin:0 10px 4px 0}.nsk-content-meta-info .author-info,.nsk-content-meta-info .content-info{font-size:11px}.nsk-content-meta-info .author-info>*,.nsk-content-meta-info .content-info>*{vertical-align:middle}.nsk-content-meta-info .content-info{color:#858585}.nsk-content-meta-info .author-name{font-size:15px;font-weight:700}.nsk-content-meta-info .is-poster{padding:0 3px;border:1px solid #00eaff;color:#00eaff;border-radius:3px}.nsk-content-meta-info .date-updated,.nsk-content-meta-info .content-category{margin-left:4px}.signature{border-top:1px dashed #e2e2e2;color:#787878;max-height:44px;overflow:hidden;padding-top:5px}.signature a{color:#55b786}.signature a:hover{color:#23dc7f}.signature strong{font-weight:400}.signature>*{opacity:.5;transition:opacity .2s}.signature:hover>*{opacity:.7}.signature{max-height:44px;overflow:hidden}#fast-nav-button-group{position:fixed;right:50px;right:calc(50% - 590px);z-index:99;bottom:40px}@media screen and (max-width:500px){#fast-nav-button-group{right:30px}}#fast-nav-button-group .nav-item-btn{position:absolute;right:0}#fast-nav-button-group .nav-item-btn:nth-last-child(1){bottom:0}#fast-nav-button-group .nav-item-btn:nth-last-child(2){bottom:40px}#fast-nav-button-group .nav-item-btn:nth-last-child(3){bottom:80px}.nav-item-btn{display:none;width:30px;height:30px;justify-content:center;align-items:center;box-sizing:border-box;border:1px solid var(--glass-color);border-radius:20%;background-color:var(--bg-main-color);box-shadow:0 0 10px #0000004d}@media screen and (max-width:500px){.nav-item-btn{box-shadow:none;border:1px solid rgba(0,0,0,.15)}}.nav-item-btn .iconpark-icon{width:26px;height:26px;color:#999;cursor:pointer}@media screen and (min-width:500px){.nav-item-btn .iconpark-icon:hover{color:var(--link-hover-color)}}#back-to-parent{display:flex}.post-content img{cursor:pointer}.image-box{cursor:pointer;z-index:9999;background-color:#000c;top:50%;transform:translateY(-50%) translate(-50%);left:50%;position:fixed;padding:0 10%;box-sizing:border-box;width:100%;overflow:auto;height:100%;line-height:100vh}@media screen and (max-width:500px){.image-box{padding:0}}.image-box img{max-width:100%;margin:auto;vertical-align:middle}.image-box::-webkit-scrollbar{height:5px;width:5px;background:#ffffff1a}.image-box::-webkit-scrollbar-thumb{background:#fff3;-webkit-border-radius:1ex;-webkit-box-shadow:0px 1px 2px rgba(255,255,255,.75)}.image-box::-webkit-scrollbar-corner{background:#ffffff1a}body.dark-layout{--dark-color: #333;--fade-color: #555;--gray-color: #888;--main-color: #2ea44f;--sub-color: #45ca6b;--text-color: #aaa;--link-color: #c5c5c5;--link-hover-color: #fcfcfc;--bg-main-color: #272727;--bg-sub-color: #3b3b3b;--glass-color: rgba(255, 255, 255, .05)}.dark-layout.bg1,.dark-layout.bg2{background-color:#8c8f95}@media only screen and (max-width:500px){.dark-layout.bg1,.dark-layout.bg2{background-color:#555659}}@media only screen and (min-width:500px){.dark-layout.bg1{background-image:linear-gradient(var(--fade-color) 1px,transparent 1px),linear-gradient(to right,var(--fade-color) 1px,transparent 1px);background-size:32px 32px}.dark-layout.bg2{background:linear-gradient(135deg,rgba(101,101,101,.333) 25%,transparent 25%) -40px 0px / 80px 80px,linear-gradient(225deg,#656565 25%,transparent 25%) -40px 0px / 80px 80px,linear-gradient(315deg,rgba(101,101,101,.333) 25%,transparent 25%) 0px 0px / 80px 80px,linear-gradient(45deg,#656565 25%,#3b3b3b 25%) 0px 0px / 80px 80px}}.dark-layout #nsk-body{box-shadow:0 0 8px #000000b3}@media only screen and (max-width:500px){.dark-layout #nsk-body{box-shadow:0 0 8px #00000073}}.dark-layout .user-card .user-stat{background-color:var(--bg-sub-color)!important;color:var(--text-color)!important}.dark-layout .user-card .user-stat a{color:var(--link-color)!important}.dark-layout .user-card .user-stat a:hover{color:var(--link-hover-color)!important}.dark-layout .hover-user-card{background-color:#333!important}.dark-layout .avatar-normal{box-shadow:0 0 2px #00000080}.dark-layout .btn{background-color:#158736!important}.dark-layout .btn:hover{background-color:#23af4a!important}.dark-layout .md-editor{color:#ddd;background-color:var(--bg-sub-color)}.dark-layout .md-editor .title-input:hover,.dark-layout .md-editor .content-area #markdown-input:hover{outline:#1f1f1f 1px solid!important}.dark-layout .md-editor .tab-select,.dark-layout .md-editor textarea,.dark-layout .md-editor .title-input,.dark-layout .md-editor #mde-title{color:#ddd;background-color:var(--bg-sub-color)}.dark-layout .md-editor textarea,.dark-layout .md-editor #mde-title{color:#ddd}.dark-layout .md-editor #mde-title::-moz-placeholder{color:#bbb!important}.dark-layout .md-editor #mde-title::placeholder{color:#bbb!important}.dark-layout .md-editor ::-moz-placeholder{color:#575757!important}.dark-layout .md-editor ::placeholder{color:#575757!important}.dark-layout .md-editor .expression{background-color:#515151!important}.dark-layout header{box-shadow:0 0 6px #000c}@media screen and (max-width:500px){.dark-layout header{box-shadow:none}}.dark-layout #nsk-head{display:flex;align-items:center}@media screen and (max-width:500px){.dark-layout #nsk-head{box-shadow:0 0 5px #00000073}}.dark-layout .mobile-nav{box-shadow:0 0 3px #00000073}@media screen and (max-width:500px){.dark-layout .nav-menu .right-button-group{border-left:1px solid rgba(0,0,0,.3)!important}.dark-layout .nav-menu .meta-button{background-color:#074d26}}.dark-layout #nsk-body-left .post-list .post-list-item{border-bottom:1px solid rgba(0,0,0,.3)}.dark-layout #nsk-right-panel-container .nsk-panel ul li:nth-last-child(n+2){border-bottom:1px solid rgba(0,0,0,.15)}.dark-layout .nsk-panel{box-shadow:0 0 5px #0006!important}.dark-layout .post-content{color:var(--text-color)}.dark-layout .post-content h2,.dark-layout .post-content hr{border-bottom:1px solid rgba(0,0,0,.3)}.dark-layout .post-content h3,.dark-layout .post-content h4,.dark-layout .post-content h5,.dark-layout .post-content h6{color:#a4a8ae}.dark-layout .post-content code,.dark-layout .post-content pre{background:#2e2e04;border:1px solid #56560b}.dark-layout .post-content pre code{border:0;padding:0}.dark-layout .post-content blockquote{background:#ffffff0d;border-left:4px solid rgba(255,255,255,.1)}.dark-layout .post-content table{background:#323232;border:1px solid #1e1d1d}.dark-layout .post-content table thead th{background:#333435}.dark-layout .post-content table thead th,.dark-layout .post-content table td,.dark-layout .post-content table table th{border-bottom:1px solid #1e1d1d;border-right:1px solid #1e1d1d}.dark-layout .signature{border-top:1px dashed rgba(0,0,0,.3)}.dark-layout #left-slide-panel{background-color:#0a3228!important}.dark-layout .skeleton{background:#444;animation:loading2 2s ease infinite}@keyframes loading2{0%{background-size:300% 100%;background-image:linear-gradient(100deg,#3f3f3f 40%,#2f2f2f,#3f3f3f 60%);background-position:100% 50%}to{background-size:300% 100%;background-image:linear-gradient(100deg,#3f3f3f 40%,#2f2f2f,#3f3f3f 60%);background-position:0 50%}}.dark-layout .ruling-log table tr,.dark-layout .invite-panel table tr,.dark-layout .block-list table tr,.dark-layout .credit-table table tr{border:1px solid #505050}.dark-layout .nsk-friends,.dark-layout .nsk-providers{color:#ddd}.dark-layout .nsk-friends a,.dark-layout .nsk-providers a{font-weight:700;color:#ddd}.dark-layout .nsk-friends a:hover,.dark-layout .nsk-providers a:hover,.dark-layout .head-info{color:#fff}.dark-layout .pure-form legend{color:var(--text-color);border-bottom:1px solid rgba(0,0,0,.4)}.dark-layout .pure-form input[type=text],.dark-layout .pure-form input[type=password],.dark-layout .pure-form input[type=email],.dark-layout .pure-form input[type=number],.dark-layout .pure-form textarea{background-color:var(--bg-sub-color);box-shadow:inset 0 1px 3px #0006;border:1px solid var(--bg-sub-color);color:#eee}.dark-layout .pure-form .pure-button{background-color:#858585;color:#eee}.dark-layout .pure-form .iconpark-icon{color:#eee!important}.dark-layout #search-site2{background-color:#555;border:1px solid #666}.dark-layout .nsk-notification .app-title{color:#d5d5d5}.dark-layout .message-item .content-column .content{background-color:#2d3730!important}.dark-layout .message-input textarea{background-color:var(--bg-sub-color)!important;color:var(--text-color)}.dark-layout .comment-menu .menu-item:hover{color:#ccc!important}.CodeMirror-simplescroll-horizontal div,.CodeMirror-simplescroll-vertical div{position:absolute;background:#ccc;box-sizing:border-box;border:1px solid #bbb;border-radius:2px}.CodeMirror-simplescroll-horizontal,.CodeMirror-simplescroll-vertical{position:absolute;z-index:6;background:#eee}.CodeMirror-simplescroll-horizontal{bottom:0;left:0;height:8px}.CodeMirror-simplescroll-horizontal div{bottom:0;height:100%}.CodeMirror-simplescroll-vertical{right:0;top:0;width:8px}.CodeMirror-simplescroll-vertical div{right:0;width:100%}.CodeMirror-overlayscroll .CodeMirror-scrollbar-filler,.CodeMirror-overlayscroll .CodeMirror-gutter-filler{display:none}.CodeMirror-overlayscroll-horizontal div,.CodeMirror-overlayscroll-vertical div{position:absolute;background:#bcd;border-radius:3px}.CodeMirror-overlayscroll-horizontal,.CodeMirror-overlayscroll-vertical{position:absolute;z-index:6}.CodeMirror-overlayscroll-horizontal{bottom:0;left:0;height:6px}.CodeMirror-overlayscroll-horizontal div{bottom:0;height:100%}.CodeMirror-overlayscroll-vertical{right:0;top:0;width:6px}.CodeMirror-overlayscroll-vertical div{right:0;width:100%}.CodeMirror{font-family:monospace;height:300px;color:#000;direction:ltr}.CodeMirror-lines{padding:4px 0}.CodeMirror pre.CodeMirror-line,.CodeMirror pre.CodeMirror-line-like{padding:0 4px}.CodeMirror-scrollbar-filler,.CodeMirror-gutter-filler{background-color:#fff}.CodeMirror-gutters{border-right:1px solid #ddd;background-color:#f7f7f7;white-space:nowrap}.CodeMirror-linenumber{padding:0 3px 0 5px;min-width:20px;text-align:right;color:#999;white-space:nowrap}.CodeMirror-guttermarker{color:#000}.CodeMirror-guttermarker-subtle{color:#999}.CodeMirror-cursor{border-left:1px solid black;border-right:none;width:0}.CodeMirror div.CodeMirror-secondarycursor{border-left:1px solid silver}.cm-fat-cursor .CodeMirror-cursor{width:auto;border:0!important;background:#7e7}.cm-fat-cursor div.CodeMirror-cursors{z-index:1}.cm-fat-cursor .CodeMirror-line::selection,.cm-fat-cursor .CodeMirror-line>span::selection,.cm-fat-cursor .CodeMirror-line>span>span::selection{background:transparent}.cm-fat-cursor .CodeMirror-line::-moz-selection,.cm-fat-cursor .CodeMirror-line>span::-moz-selection,.cm-fat-cursor .CodeMirror-line>span>span::-moz-selection{background:transparent}.cm-fat-cursor{caret-color:transparent}@keyframes blink{50%{background-color:transparent}}.cm-tab{display:inline-block;text-decoration:inherit}.CodeMirror-rulers{position:absolute;inset:-50px 0 0;overflow:hidden}.CodeMirror-ruler{border-left:1px solid #ccc;top:0;bottom:0;position:absolute}.cm-s-default .cm-header{color:#00f}.cm-s-default .cm-quote{color:#090}.cm-negative{color:#d44}.cm-positive{color:#292}.cm-header,.cm-strong{font-weight:700}.cm-em{font-style:italic}.cm-link{text-decoration:underline}.cm-strikethrough{text-decoration:line-through}.cm-s-default .cm-keyword{color:#708}.cm-s-default .cm-atom{color:#219}.cm-s-default .cm-number{color:#164}.cm-s-default .cm-def{color:#00f}.cm-s-default .cm-variable-2{color:#05a}.cm-s-default .cm-variable-3,.cm-s-default .cm-type{color:#085}.cm-s-default .cm-comment{color:#a50}.cm-s-default .cm-string{color:#a11}.cm-s-default .cm-string-2{color:#f50}.cm-s-default .cm-meta,.cm-s-default .cm-qualifier{color:#555}.cm-s-default .cm-builtin{color:#30a}.cm-s-default .cm-bracket{color:#997}.cm-s-default .cm-tag{color:#170}.cm-s-default .cm-attribute{color:#00c}.cm-s-default .cm-hr{color:#999}.cm-s-default .cm-link{color:#00c}.cm-s-default .cm-error,.cm-invalidchar{color:red}.CodeMirror-composing{border-bottom:2px solid}div.CodeMirror span.CodeMirror-matchingbracket{color:#0b0}div.CodeMirror span.CodeMirror-nonmatchingbracket{color:#a22}.CodeMirror-matchingtag{background:#ff96004d}.CodeMirror-activeline-background{background:#e8f2ff}.CodeMirror{position:relative;overflow:hidden;background:#fff}.CodeMirror-scroll{overflow:scroll!important;margin-bottom:-50px;margin-right:-50px;padding-bottom:50px;height:100%;outline:none;position:relative;z-index:0}.CodeMirror-sizer{position:relative;border-right:50px solid transparent}.CodeMirror-vscrollbar,.CodeMirror-hscrollbar,.CodeMirror-scrollbar-filler,.CodeMirror-gutter-filler{position:absolute;z-index:6;display:none;outline:none}.CodeMirror-vscrollbar{right:0;top:0;overflow-x:hidden;overflow-y:scroll}.CodeMirror-hscrollbar{bottom:0;left:0;overflow-y:hidden;overflow-x:scroll}.CodeMirror-scrollbar-filler{right:0;bottom:0}.CodeMirror-gutter-filler{left:0;bottom:0}.CodeMirror-gutters{position:absolute;left:0;top:0;min-height:100%;z-index:3}.CodeMirror-gutter{white-space:normal;height:100%;display:inline-block;vertical-align:top;margin-bottom:-50px}.CodeMirror-gutter-wrapper{position:absolute;z-index:4;background:none!important;border:none!important}.CodeMirror-gutter-background{position:absolute;top:0;bottom:0;z-index:4}.CodeMirror-gutter-elt{position:absolute;cursor:default;z-index:4}.CodeMirror-gutter-wrapper ::selection{background-color:transparent}.CodeMirror-gutter-wrapper ::-moz-selection{background-color:transparent}.CodeMirror-lines{cursor:text;min-height:1px}.CodeMirror pre.CodeMirror-line,.CodeMirror pre.CodeMirror-line-like{border-radius:0;border-width:0;background:transparent;font-family:inherit;font-size:inherit;margin:0;white-space:pre;word-wrap:normal;line-height:inherit;color:inherit;z-index:2;position:relative;overflow:visible;-webkit-tap-highlight-color:transparent;font-variant-ligatures:contextual}.CodeMirror-wrap pre.CodeMirror-line,.CodeMirror-wrap pre.CodeMirror-line-like{word-wrap:break-word;white-space:pre-wrap;word-break:normal}.CodeMirror-linebackground{position:absolute;inset:0;z-index:0}.CodeMirror-linewidget{position:relative;z-index:2;padding:.1px}.CodeMirror-rtl pre{direction:rtl}.CodeMirror-code{outline:none}.CodeMirror-scroll,.CodeMirror-sizer,.CodeMirror-gutter,.CodeMirror-gutters,.CodeMirror-linenumber{box-sizing:content-box}.CodeMirror-measure{position:absolute;width:100%;height:0;overflow:hidden;visibility:hidden}.CodeMirror-cursor{position:absolute;pointer-events:none}.CodeMirror-measure pre{position:static}div.CodeMirror-cursors{visibility:hidden;position:relative;z-index:3}div.CodeMirror-dragcursors,.CodeMirror-focused div.CodeMirror-cursors{visibility:visible}.CodeMirror-selected{background:#d9d9d9}.CodeMirror-focused .CodeMirror-selected{background:#d7d4f0}.CodeMirror-crosshair{cursor:crosshair}.CodeMirror-line::selection,.CodeMirror-line>span::selection,.CodeMirror-line>span>span::selection{background:#d7d4f0}.CodeMirror-line::-moz-selection,.CodeMirror-line>span::-moz-selection,.CodeMirror-line>span>span::-moz-selection{background:#d7d4f0}.cm-searching{background-color:#ffa;background-color:#ff06}.cm-force-border{padding-right:.1px}@media print{.CodeMirror div.CodeMirror-cursors{visibility:hidden}}.cm-tab-wrap-hack:after{content:\"\"}span.CodeMirror-selectedtext{background:none}#code-mirror-editor{height:100%}.no-line-number .CodeMirror-linenumber,.no-line-number .CodeMirror-linenumbers{display:none}.CodeMirror{background-color:var(--bg-sub-color);height:100%}.CodeMirror-cursor{border-left:1px solid var(--text-color)}.CodeMirror-placeholder{color:#0003!important}.dark-layout .CodeMirror-placeholder{color:#fff3!important}.cm-s-nsk .CodeMirror-gutters{background-color:var(--bg-sub-color)}.light-layout .cm-s-nsk .CodeMirror-gutters{border-right:1px solid rgba(0,0,0,.05)}.dark-layout .cm-s-nsk .CodeMirror-gutters{border-right:1px solid rgba(0,0,0,.15)}.cm-s-nsk .cm-header{color:var(--text-color)}.cm-s-nsk .cm-header-1{color:#2ea44f}.cm-s-nsk .cm-variable-2{color:#166c9d}.cm-s-nsk .cm-s-default .cm-quote{color:#9fab3a}.cm-s-nsk .cm-link,.cm-s-nsk .cm-link+.cm-url{color:#0dbc79}.CodeMirror-focused div.CodeMirror-cursors{visibility:visible}.CodeMirror{font-size:14px;color:var(--text-color)}.CodeMirror-activeline-background{background-color:transparent}.mde-toolbar[data-v-ef03aa6c]{border-top:1px solid rgba(0,0,0,.1);box-sizing:border-box;padding:0 10px;line-height:1;height:28px;display:flex;align-items:center}@media screen and (max-width:450px){.mde-toolbar[data-v-ef03aa6c]{padding:0;display:flex;justify-content:space-around}}@media screen and (max-width:500px){.mde-toolbar[data-v-ef03aa6c]{padding:0 5px}}.mde-toolbar .toolbar-item[data-v-ef03aa6c],.mde-toolbar .sep[data-v-ef03aa6c]{margin:0 2px}.mde-toolbar .toolbar-item[data-v-ef03aa6c]{padding:4px 3px;border-radius:2px;cursor:pointer;color:#777}.dark-layout .mde-toolbar .toolbar-item[data-v-ef03aa6c]{color:#aaa}.mde-toolbar .toolbar-item[data-v-ef03aa6c]:hover{background-color:#0000000d}.mde-toolbar .sep[data-v-ef03aa6c]{border-right:1px solid rgba(0,0,0,.2);height:22.4px}.title-input[data-v-4eb2f640]{padding:5px 20px;border-bottom:1px solid rgba(0,0,0,.1);border-top-left-radius:5px;border-top-right-radius:5px;overflow:hidden}.title-input input[data-v-4eb2f640]{width:100%;border:none;height:20px;line-height:20px;font-size:16px;font-weight:700}.title-input[data-v-4eb2f640]:hover{outline:#b4cdb9 1px solid}.md-editor[data-v-4eb2f640]{margin:30px 8px;border-radius:5px;box-shadow:0 0 3px #0000004d;background-color:var(--bg-sub-color);height:unset!important}.tab-select[data-v-4eb2f640]{display:flex;align-items:center;padding:0 1.5rem;color:#777;background-color:#f8f8f8}@media screen and (max-width:500px){.tab-select[data-v-4eb2f640]{padding:0 12px}}.tab-select .tab-option[data-v-4eb2f640]{font-size:14px;line-height:30px;height:30px;cursor:pointer;padding:0 10px}@media screen and (max-width:500px){.tab-select .tab-option.tab-option-item-2[data-v-4eb2f640]{display:none}}.editor-top-button[data-v-4eb2f640]{line-height:1;display:block;padding:4px;margin:0 2px;border-radius:3px}#editor-body[data-v-4eb2f640]{background-color:var(--bg-sub-color)}#editor-body.fullscreen-editor[data-v-4eb2f640]{display:flex;flex-direction:column;overflow:auto;position:fixed;top:0;left:0;box-sizing:border-box;width:100%;height:100vh;z-index:99999}#editor-body.fullscreen-editor #cm-editor-wrapper[data-v-4eb2f640]{height:unset}#editor-body #cm-editor-wrapper[data-v-4eb2f640]{height:250px;width:100%}#editor-body #cm-editor-wrapper.split-view-item[data-v-4eb2f640]{width:50%}.content-area[data-v-4eb2f640]{min-height:250px;border-top:1px solid rgba(0,0,0,.1);border-bottom:1px solid rgba(0,0,0,.1)}.content-area #markdown-input[data-v-4eb2f640]{border:none;width:100%;height:250px;box-sizing:border-box;resize:none;line-height:1.5;padding:.5rem}.content-area #markdown-input[data-v-4eb2f640]:hover{outline:#b4cdb9 1px solid}.content-area #markdown-input[data-v-4eb2f640]::-moz-placeholder{color:#ccc}.content-area #markdown-input[data-v-4eb2f640]::placeholder{color:#ccc}.content-area .markHtml-wrapper[data-v-4eb2f640]{padding:1rem 1.3rem;width:100%;box-sizing:border-box}.content-area .markHtml-wrapper.split-view-item[data-v-4eb2f640]{padding:0}.fullscreen-editor .content-area[data-v-4eb2f640]{flex:1}.split-view-container[data-v-4eb2f640]{display:flex}.split-view-container .split-view-item[data-v-4eb2f640]{overflow:auto;height:100%;width:50%}.split-view-container .split-view-item[data-v-4eb2f640]:nth-child(2){border-left:1px solid rgba(0,0,0,.1);box-sizing:border-box;padding-left:10px}.topic-select[data-v-4eb2f640]{display:flex;justify-content:space-between;align-items:center;padding:0 1.5rem;font-size:14px;line-height:30px;height:30px}.topic-select .submit[data-v-4eb2f640]{padding:0 1rem;font-size:14px;line-height:25px;height:25px;border-radius:4px}.topic-select .iconpark-icon[data-v-4eb2f640]{width:18px;height:18px;color:#333}.topic-select label[data-v-4eb2f640]{margin-right:10px}@media screen and (max-width:500px){.topic-select label[data-v-4eb2f640]{display:none}}.button-3[data-v-4eb2f640]{-webkit-appearance:none;-moz-appearance:none;appearance:none;background-color:#2ea44f;border:1px solid rgba(27,31,35,.15);border-radius:6px;box-shadow:#1b1f231a 0 1px;box-sizing:border-box;color:#fff;cursor:pointer;display:inline-block;font-family:-apple-system,system-ui,Segoe UI,Helvetica,Arial,sans-serif,\"Apple Color Emoji\",\"Segoe UI Emoji\";font-size:14px;font-weight:600;line-height:20px;padding:6px 16px;position:relative;text-align:center;text-decoration:none;-moz-user-select:none;user-select:none;-webkit-user-select:none;touch-action:manipulation;vertical-align:middle;white-space:nowrap}.button-3[data-v-4eb2f640]:focus:not(:focus-visible):not(.focus-visible){box-shadow:none;outline:none}.button-3[data-v-4eb2f640]:hover{background-color:#2c974b}.button-3[data-v-4eb2f640]:focus{box-shadow:#2ea44f66 0 0 0 3px;outline:none}.button-3[data-v-4eb2f640]:disabled{background-color:#94d3a2;border-color:#1b1f231a;color:#fffc;cursor:default}.button-3[data-v-4eb2f640]:active{background-color:#298e46;box-shadow:#14462033 0 1px inset}@keyframes wait-send-4eb2f640{0%{box-shadow:none}50%{box-shadow:0 0 8px gray}to{box-shadow:none}}.wait-botton[data-v-4eb2f640]{animation-name:wait-send-4eb2f640;animation-duration:1.5s;animation-iteration-count:infinite}select[data-v-4eb2f640]:focus,button[data-v-4eb2f640]:focus{outline:#b4cdb9 1px solid}.expression[data-v-4eb2f640]{display:flex;align-items:center;padding:0 5px;height:30px;background-color:#f8f8f8;border-bottom:1px solid rgba(0,0,0,.05)}.expression .exp-item[data-v-4eb2f640]{padding:0 5px;cursor:pointer;transition:all .3s}.expression .exp-item[data-v-4eb2f640]:hover{transform:scale(1.1)}.expression .exp-item.current-group[data-v-4eb2f640]{transform:scale(1.2)}.exp-container[data-v-4eb2f640]{max-height:0;box-sizing:border-box;padding:0 10px;width:100%;display:flex;justify-content:space-around;align-items:center;flex-wrap:wrap;justify-items:flex-start;overflow:hidden;transition:max-height .5s}.exp-container.open[data-v-4eb2f640]{padding:10px;display:flex;max-height:280px;overflow:auto}.exp-container.cur-sticker-group-app[data-v-4eb2f640]{display:grid;grid-template-columns:repeat(auto-fill,100px);grid-column-gap:10px;justify-items:center;width:100%;padding:20px 30px}@media screen and (max-width:560px){.exp-container.cur-sticker-group-app[data-v-4eb2f640]{padding:20px 0}}.sticker[data-v-4eb2f640]{max-width:90px;padding:5px;cursor:pointer}.sticker[data-v-4eb2f640]:hover{outline:3px dashed #afffe8}.sticker-group-app[data-v-4eb2f640]{border-left:1px solid rgba(0,0,0,.05);padding-left:4px;margin-left:4px}.xterm{cursor:text;position:relative;-moz-user-select:none;user-select:none;-ms-user-select:none;-webkit-user-select:none}.xterm.focus,.xterm:focus{outline:none}.xterm .xterm-helpers{position:absolute;top:0;z-index:5}.xterm .xterm-helper-textarea{padding:0;border:0;margin:0;position:absolute;opacity:0;left:-9999em;top:0;width:0;height:0;z-index:-5;white-space:nowrap;overflow:hidden;resize:none}.xterm .composition-view{background:#000;color:#fff;display:none;position:absolute;white-space:nowrap;z-index:1}.xterm .composition-view.active{display:block}.xterm .xterm-viewport{background-color:#000;overflow-y:scroll;cursor:default;position:absolute;inset:0}.xterm .xterm-screen{position:relative}.xterm .xterm-screen canvas{position:absolute;left:0;top:0}.xterm-char-measure-element{display:inline-block;visibility:hidden;position:absolute;top:0;left:-9999em;line-height:normal}.xterm.enable-mouse-events{cursor:default}.xterm.xterm-cursor-pointer,.xterm .xterm-cursor-pointer{cursor:pointer}.xterm.column-select.focus{cursor:crosshair}.xterm .xterm-accessibility:not(.debug),.xterm .xterm-message{position:absolute;inset:0;z-index:10;color:transparent;pointer-events:none}.xterm .xterm-accessibility-tree:not(.debug) *::-moz-selection{color:transparent}.xterm .xterm-accessibility-tree:not(.debug) *::selection{color:transparent}.xterm .xterm-accessibility-tree{font-family:monospace;-webkit-user-select:text;-moz-user-select:text;user-select:text;white-space:pre}.xterm .xterm-accessibility-tree>div{transform-origin:left;width:-moz-fit-content;width:fit-content}.xterm .live-region{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}.xterm-dim{opacity:1!important}.xterm-underline-1{text-decoration:underline}.xterm-underline-2{-webkit-text-decoration:double underline;text-decoration:double underline}.xterm-underline-3{-webkit-text-decoration:wavy underline;text-decoration:wavy underline}.xterm-underline-4{-webkit-text-decoration:dotted underline;text-decoration:dotted underline}.xterm-underline-5{-webkit-text-decoration:dashed underline;text-decoration:dashed underline}.xterm-overline{text-decoration:overline}.xterm-overline.xterm-underline-1{text-decoration:overline underline}.xterm-overline.xterm-underline-2{-webkit-text-decoration:overline double underline;text-decoration:overline double underline}.xterm-overline.xterm-underline-3{-webkit-text-decoration:overline wavy underline;text-decoration:overline wavy underline}.xterm-overline.xterm-underline-4{-webkit-text-decoration:overline dotted underline;text-decoration:overline dotted underline}.xterm-overline.xterm-underline-5{-webkit-text-decoration:overline dashed underline;text-decoration:overline dashed underline}.xterm-strikethrough{text-decoration:line-through}.xterm-screen .xterm-decoration-container .xterm-decoration{z-index:6;position:absolute}.xterm-screen .xterm-decoration-container .xterm-decoration.xterm-decoration-top-layer{z-index:7}.xterm-decoration-overview-ruler{z-index:8;position:absolute;top:0;right:0;pointer-events:none}.xterm-decoration-top{z-index:2;position:relative}.xterm .xterm-scrollable-element>.scrollbar{cursor:default}.xterm .xterm-scrollable-element>.scrollbar>.scra{cursor:pointer;font-size:11px!important}.xterm .xterm-scrollable-element>.visible{opacity:1;background:#0000;transition:opacity .1s linear;z-index:11}.xterm .xterm-scrollable-element>.invisible{opacity:0;pointer-events:none}.xterm .xterm-scrollable-element>.invisible.fade{transition:opacity .8s linear}.xterm .xterm-scrollable-element>.shadow{position:absolute;display:none}.xterm .xterm-scrollable-element>.shadow.top{display:block;top:0;left:3px;height:3px;width:100%;box-shadow:var(--vscode-scrollbar-shadow, #000) 0 6px 6px -6px inset}.xterm .xterm-scrollable-element>.shadow.left{display:block;top:3px;left:0;height:100%;width:3px;box-shadow:var(--vscode-scrollbar-shadow, #000) 6px 0 6px -6px inset}.xterm .xterm-scrollable-element>.shadow.top-left-corner{display:block;top:0;left:0;height:3px;width:3px}.xterm .xterm-scrollable-element>.shadow.top.left{box-shadow:var(--vscode-scrollbar-shadow, #000) 6px 0 6px -6px inset}.terminal-container[data-v-1aeea7a5]{--terminal-border-color: gray;--terminal-border-color: #595bb6;--terminal-border-color: #2ea44f;--terminal-border-color: #b6a459;padding:0 4px 4px;background-color:var(--terminal-border-color);inset:222px 1055px 556px 481px;box-shadow:0 4px 30px #0000001a}body.dark-layout .terminal-container[data-v-1aeea7a5]{--terminal-border-color: #3b3b3b;--terminal-border-color: #2ea44f;--terminal-border-color: #99894b}.terminal-header[data-v-1aeea7a5]{height:30px;line-height:30px;color:#fff;font-family:monospace;position:relative;text-align:left;padding-left:30px;font-size:16px}.terminal-header svg[data-v-1aeea7a5]{position:absolute;width:18px;height:18px;transform:translateY(-50%);top:50%}.terminal-header svg.left[data-v-1aeea7a5]{left:6px}.terminal-header svg.right[data-v-1aeea7a5]{right:6px;cursor:pointer}.terminal-padding[data-v-1aeea7a5]{padding:8px;border-radius:4px;background-color:#282c34;overflow-x:auto;overflow-y:hidden}.xterm-wrapper[data-v-1aeea7a5]{width:100%;min-width:640px;overflow:hidden}.bottom-fold-button[data-v-1aeea7a5]{text-align:center;color:#fff;line-height:24px;height:24px;margin-bottom:-4px}.bottom-fold-button svg[data-v-1aeea7a5]{cursor:pointer}div.embedMode.terminal-container[data-v-1aeea7a5]{border-radius:6px;padding:1.25rem 1.5rem;--terminal-border-color: #282c34}div.embedMode.terminal-container .terminal-padding[data-v-1aeea7a5]{padding:0;border-radius:0}.xterm .xterm-screen{pointer-events:none}.xterm .xterm-viewport{pointer-events:auto}.xterm-rows span{pointer-events:none}.xterm-wrapper .slider{width:8px!important;border-radius:4px!important;opacity:.5}.xterm-wrapper .slider{width:8px!important;border-radius:4px!important;opacity:.5;left:unset!important;right:0}.xterm-cursor{display:none!important}input[type=text][data-v-77b99359]:disabled{background-color:unset;color:#333}.pure-form-message.invalid[data-v-77b99359]{color:#c51515}fieldset[data-v-77b99359]{display:flex;gap:4px}table[data-v-03857115]{border:1px solid #ccc;border-collapse:collapse;margin:0;padding:0;width:100%}table tr[data-v-03857115]{border:1px solid #ddd;padding:5px}table th[data-v-03857115],table td[data-v-03857115]{padding:10px;text-align:center}table th[data-v-03857115]{font-size:14px;letter-spacing:1px;text-transform:uppercase}.form-ui[data-v-03857115]{display:flex;align-items:center}.form-ui[data-v-03857115]>*{margin-right:6px}.form-ui label[data-v-03857115]{font-size:14px;padding:3px 8px;background:linear-gradient(45deg,#ffc225,#e79f0442);color:#333}.form-ui input[type=number][data-v-03857115]{flex:1;max-width:80px;padding:6px 3px;border:1px solid rgba(0,0,0,.4)}.form-ui .not-enough[data-v-03857115]{color:#d22424}.risk-alert[data-v-e6c3cbc6]{display:flex;align-items:center;margin:0 20px 20px;gap:10px;padding:12px 14px;border-radius:12px;background:#fff8f1;border:1px solid #ffd8b5;color:#d46b08;font-size:14px;line-height:1.5;box-shadow:0 2px 8px #0000000a}.risk-alert__icon[data-v-e6c3cbc6]{width:18px;height:18px;flex-shrink:0}.risk-alert__text[data-v-e6c3cbc6]{flex:1}.risk-alert__close[data-v-e6c3cbc6]{border:0;background:transparent;cursor:pointer;color:inherit;font-size:18px;line-height:1;opacity:.7}.risk-alert__close[data-v-e6c3cbc6]:hover{opacity:1}.fade-enter-active[data-v-e6c3cbc6],.fade-leave-active[data-v-e6c3cbc6]{transition:all .2s ease}.fade-enter-from[data-v-e6c3cbc6],.fade-leave-to[data-v-e6c3cbc6]{opacity:0;transform:translateY(-6px)}.contact-methods[data-v-0b46e99b]{margin:auto;display:flex;gap:16px}.invite-link[data-v-0b46e99b]{color:#1e7bcf;font-weight:700;text-decoration:underline}.pure-radio[data-v-0b46e99b]{display:flex;align-items:center;gap:8px}#register[data-v-0b46e99b]{background:#fff;padding:30px;margin-top:30px;box-shadow:0 0 10px #0000001a}#register h1[data-v-0b46e99b]{color:#2ea44f;margin-bottom:15px}#register [for=password-reinput][data-v-0b46e99b]{margin:4px 0;display:inline-block;color:#555}#register>form[data-v-0b46e99b]{margin:0 20px}#register>form>fieldset input[type=email][data-v-0b46e99b],#register>form>fieldset input[type=text][data-v-0b46e99b],#register>form>fieldset input[type=password][data-v-0b46e99b]{width:100%}#register>form>fieldset>legend[data-v-0b46e99b]{font-weight:700;font-size:1.1rem;margin-top:10px}.pure-form-message.invalid[data-v-0b46e99b]{color:#c51515}@keyframes vicp_progress{0%{background-position-y:0}to{background-position-y:40px}}@keyframes vicp{0%{opacity:0;transform:scale(0) translatey(-60px)}to{opacity:1;transform:scale(1) translatey(0)}}.vue-image-crop-upload{position:fixed;display:block;box-sizing:border-box;z-index:10000;inset:0;width:100%;height:100%;background-color:#000000a6;-webkit-tap-highlight-color:transparent;-moz-tap-highlight-color:transparent}.vue-image-crop-upload .vicp-wrap{box-shadow:0 1px 3px #0000003b;position:fixed;display:block;box-sizing:border-box;z-index:10000;inset:0;margin:auto;width:100%;max-width:600px;height:330px;padding:25px;background-color:#fff;border-radius:2px;animation:vicp .12s ease-in}.vue-image-crop-upload .vicp-wrap .vicp-close{position:absolute;right:-30px;top:-30px}.vue-image-crop-upload .vicp-wrap .vicp-close .vicp-icon4{position:relative;display:block;width:30px;height:30px;cursor:pointer;transition:transform .18s;transform:rotate(0)}.vue-image-crop-upload .vicp-wrap .vicp-close .vicp-icon4:after,.vue-image-crop-upload .vicp-wrap .vicp-close .vicp-icon4:before{box-shadow:0 1px 3px #0000003b;content:\"\";position:absolute;top:12px;left:4px;width:20px;height:3px;transform:rotate(45deg);background-color:#fff}.vue-image-crop-upload .vicp-wrap .vicp-close .vicp-icon4:after{transform:rotate(-45deg)}.vue-image-crop-upload .vicp-wrap .vicp-close .vicp-icon4:hover{transform:rotate(90deg)}.vue-image-crop-upload .vicp-wrap .vicp-step1 .vicp-drop-area{position:relative;box-sizing:border-box;padding:35px;height:170px;background-color:#00000008;text-align:center;border:1px dashed rgba(0,0,0,.08);overflow:hidden}.vue-image-crop-upload .vicp-wrap .vicp-step1 .vicp-drop-area .vicp-icon1{display:block;margin:0 auto 6px;width:42px;height:42px;overflow:hidden}.vue-image-crop-upload .vicp-wrap .vicp-step1 .vicp-drop-area .vicp-icon1 .vicp-icon1-arrow{display:block;margin:0 auto;width:0;height:0;border-bottom:14.7px solid rgba(0,0,0,.3);border-left:14.7px solid transparent;border-right:14.7px solid transparent}.vue-image-crop-upload .vicp-wrap .vicp-step1 .vicp-drop-area .vicp-icon1 .vicp-icon1-body{display:block;width:12.6px;height:14.7px;margin:0 auto;background-color:#0000004d}.vue-image-crop-upload .vicp-wrap .vicp-step1 .vicp-drop-area .vicp-icon1 .vicp-icon1-bottom{box-sizing:border-box;display:block;height:12.6px;border:6px solid rgba(0,0,0,.3);border-top:none}.vue-image-crop-upload .vicp-wrap .vicp-step1 .vicp-drop-area .vicp-hint{display:block;padding:15px;font-size:14px;color:#666;line-height:30px}.vue-image-crop-upload .vicp-wrap .vicp-step1 .vicp-drop-area .vicp-no-supported-hint{display:block;position:absolute;top:0;left:0;padding:30px;width:100%;height:60px;line-height:30px;background-color:#eee;text-align:center;color:#666;font-size:14px}.vue-image-crop-upload .vicp-wrap .vicp-step1 .vicp-drop-area:hover{cursor:pointer;border-color:#0000001a;background-color:#0000000d}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop{overflow:hidden}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left{float:left}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-img-container{position:relative;display:block;width:240px;height:180px;background-color:#e5e5e0;overflow:hidden}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-img-container .vicp-img{position:absolute;display:block;cursor:move;-webkit-user-select:none;-moz-user-select:none;user-select:none}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-img-container .vicp-img-shade{box-shadow:0 2px 6px #0000002e;position:absolute;background-color:#f1f2f3cc}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-img-container .vicp-img-shade.vicp-img-shade-1{top:0;left:0}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-img-container .vicp-img-shade.vicp-img-shade-2{bottom:0;right:0}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-rotate{position:relative;width:240px;height:18px}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-rotate i{display:block;width:18px;height:18px;border-radius:100%;line-height:18px;text-align:center;font-size:12px;font-weight:700;background-color:#00000014;color:#fff;overflow:hidden}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-rotate i:hover{box-shadow:0 1px 3px #0000001f;cursor:pointer;background-color:#00000024}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-rotate i:first-child{float:left}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-rotate i:last-child{float:right}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range{position:relative;margin:30px 0 10px;width:240px;height:18px}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range .vicp-icon5,.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range .vicp-icon6{position:absolute;top:0;width:18px;height:18px;border-radius:100%;background-color:#00000014}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range .vicp-icon5:hover,.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range .vicp-icon6:hover{box-shadow:0 1px 3px #0000001f;cursor:pointer;background-color:#00000024}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range .vicp-icon5{left:0}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range .vicp-icon5:before{position:absolute;content:\"\";display:block;left:3px;top:8px;width:12px;height:2px;background-color:#fff}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range .vicp-icon6{right:0}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range .vicp-icon6:before{position:absolute;content:\"\";display:block;left:3px;top:8px;width:12px;height:2px;background-color:#fff}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range .vicp-icon6:after{position:absolute;content:\"\";display:block;top:3px;left:8px;width:2px;height:12px;background-color:#fff}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]{display:block;padding-top:5px;margin:0 auto;width:180px;height:8px;vertical-align:top;background:transparent;-webkit-appearance:none;-moz-appearance:none;appearance:none;cursor:pointer}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]:focus{outline:none}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]::-webkit-slider-thumb{box-shadow:0 2px 6px #0000002e;-webkit-appearance:none;appearance:none;margin-top:-3px;width:12px;height:12px;background-color:#61c091;border-radius:100%;border:none;-webkit-transition:.2s;transition:.2s}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]::-moz-range-thumb{box-shadow:0 2px 6px #0000002e;-moz-appearance:none;appearance:none;width:12px;height:12px;background-color:#61c091;border-radius:100%;border:none;-moz-transition:.2s;transition:.2s}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]::-ms-thumb{box-shadow:0 2px 6px #0000002e;appearance:none;width:12px;height:12px;background-color:#61c091;border:none;border-radius:100%;-ms-transition:.2s;transition:.2s}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]:active::-moz-range-thumb{box-shadow:0 1px 3px #0000003b;width:14px;height:14px}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]:active::-ms-thumb{box-shadow:0 1px 3px #0000003b;width:14px;height:14px}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]:active::-webkit-slider-thumb{box-shadow:0 1px 3px #0000003b;margin-top:-4px;width:14px;height:14px}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]::-webkit-slider-runnable-track{box-shadow:0 1px 3px #0000001f;width:100%;height:6px;cursor:pointer;border-radius:2px;border:none;background-color:#44aa774d}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]::-moz-range-track{box-shadow:0 1px 3px #0000001f;width:100%;height:6px;cursor:pointer;border-radius:2px;border:none;background-color:#44aa774d}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]::-ms-track{box-shadow:0 1px 3px #0000001f;width:100%;cursor:pointer;background:transparent;border-color:transparent;color:transparent;height:6px;border-radius:2px;border:none}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]::-ms-fill-lower{background-color:#44aa774d}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]::-ms-fill-upper{background-color:#44aa7726}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]:focus::-webkit-slider-runnable-track{background-color:#44aa7780}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]:focus::-moz-range-track{background-color:#44aa7780}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]:focus::-ms-fill-lower{background-color:#44aa7773}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range input[type=range]:focus::-ms-fill-upper{background-color:#44aa7740}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-right{float:right}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-right .vicp-preview{height:150px;overflow:hidden}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-right .vicp-preview .vicp-preview-item{position:relative;padding:5px;width:100px;height:100px;float:left;margin-right:16px}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-right .vicp-preview .vicp-preview-item span{position:absolute;bottom:-30px;width:100%;font-size:14px;color:#bbb;display:block;text-align:center}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-right .vicp-preview .vicp-preview-item img{position:absolute;display:block;inset:0;margin:auto;padding:3px;background-color:#fff;border:1px solid rgba(0,0,0,.15);overflow:hidden;-webkit-user-select:none;-moz-user-select:none;user-select:none}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-right .vicp-preview .vicp-preview-item.vicp-preview-item-circle{margin-right:0}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-right .vicp-preview .vicp-preview-item.vicp-preview-item-circle img{border-radius:100%}.vue-image-crop-upload .vicp-wrap .vicp-step3 .vicp-upload{position:relative;box-sizing:border-box;padding:35px;height:170px;background-color:#00000008;text-align:center;border:1px dashed #ddd}.vue-image-crop-upload .vicp-wrap .vicp-step3 .vicp-upload .vicp-loading{display:block;padding:15px;font-size:16px;color:#999;line-height:30px}.vue-image-crop-upload .vicp-wrap .vicp-step3 .vicp-upload .vicp-progress-wrap{margin-top:12px;background-color:#00000014;border-radius:3px}.vue-image-crop-upload .vicp-wrap .vicp-step3 .vicp-upload .vicp-progress-wrap .vicp-progress{position:relative;display:block;height:5px;border-radius:3px;background-color:#4a7;box-shadow:0 2px 6px #44aa774d;transition:width .15s linear;background-image:linear-gradient(-45deg,rgba(255,255,255,.2) 25%,transparent 25%,transparent 50%,rgba(255,255,255,.2) 50%,rgba(255,255,255,.2) 75%,transparent 75%,transparent);background-size:40px 40px;animation:vicp_progress .5s linear infinite}.vue-image-crop-upload .vicp-wrap .vicp-step3 .vicp-upload .vicp-progress-wrap .vicp-progress:after{content:\"\";position:absolute;display:block;top:-3px;right:-3px;width:9px;height:9px;border:1px solid rgba(245,246,247,.7);box-shadow:0 1px 4px #44aa77b3;border-radius:100%;background-color:#4a7}.vue-image-crop-upload .vicp-wrap .vicp-step3 .vicp-upload .vicp-error,.vue-image-crop-upload .vicp-wrap .vicp-step3 .vicp-upload .vicp-success{height:100px;line-height:100px}.vue-image-crop-upload .vicp-wrap .vicp-operate{position:absolute;right:20px;bottom:20px}.vue-image-crop-upload .vicp-wrap .vicp-operate a{position:relative;float:left;display:block;margin-left:10px;width:100px;height:36px;line-height:36px;text-align:center;cursor:pointer;font-size:14px;color:#4a7;border-radius:2px;overflow:hidden;-webkit-user-select:none;-moz-user-select:none;user-select:none}.vue-image-crop-upload .vicp-wrap .vicp-operate a:hover{background-color:#00000008}.vue-image-crop-upload .vicp-wrap .vicp-error,.vue-image-crop-upload .vicp-wrap .vicp-success{display:block;font-size:14px;line-height:24px;height:24px;color:#d10;text-align:center;vertical-align:top}.vue-image-crop-upload .vicp-wrap .vicp-success{color:#4a7}.vue-image-crop-upload .vicp-wrap .vicp-icon3{position:relative;display:inline-block;width:20px;height:20px;top:4px}.vue-image-crop-upload .vicp-wrap .vicp-icon3:after{position:absolute;top:3px;left:6px;width:6px;height:10px;border-width:0 2px 2px 0;border-color:#4a7;border-style:solid;transform:rotate(45deg);content:\"\"}.vue-image-crop-upload .vicp-wrap .vicp-icon2{position:relative;display:inline-block;width:20px;height:20px;top:4px}.vue-image-crop-upload .vicp-wrap .vicp-icon2:after,.vue-image-crop-upload .vicp-wrap .vicp-icon2:before{content:\"\";position:absolute;top:9px;left:4px;width:13px;height:2px;background-color:#d10;transform:rotate(45deg)}.vue-image-crop-upload .vicp-wrap .vicp-icon2:after{transform:rotate(-45deg)}.e-ripple{position:absolute;border-radius:100%;background-color:#00000026;background-clip:padding-box;pointer-events:none;-webkit-user-select:none;-moz-user-select:none;user-select:none;transform:scale(0);opacity:1}.e-ripple.z-active{opacity:0;transform:scale(2);transition:opacity 1.2s ease-out,transform .6s ease-out}@media screen and (max-width:520px){.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left{float:none}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-img-container{margin:auto}.vue-image-crop-upload .vicp-wrap .vicp-step2 .vicp-crop .vicp-crop-left .vicp-range{margin-left:auto;margin-right:auto}}.personal-info[data-v-d9e1b90e]{padding:10px 20px}.personal-info input[type=text][data-v-d9e1b90e]{max-width:450px;width:100%}.personal-info textarea[data-v-d9e1b90e]{width:100%;line-height:1.5}.avatar[data-v-d9e1b90e]{border-radius:9px;max-width:100px;box-shadow:0 0 4px #00000003}.set-avatar[data-v-d9e1b90e]{height:200px;display:flex;justify-content:center;align-items:center}.set-avatar a[data-v-d9e1b90e]{margin-left:2rem}.pure-form legend[data-v-74e07c9b]{font-size:120%;font-weight:700}.pure-form .pure-form-message.invalid[data-v-74e07c9b]{color:#c51515}.pure-form input[type=email][data-v-74e07c9b],.pure-form input[type=text][data-v-74e07c9b],.pure-form input[type=password][data-v-74e07c9b]{width:100%;margin:5px 0}.ip-list[data-v-74e07c9b],.password-config[data-v-74e07c9b]{margin:6px 20px;padding:10px;border-radius:3px;background-color:#000000b8;color:#fff}.ip-list .ip-item[data-v-74e07c9b],.password-config .ip-item[data-v-74e07c9b]{display:flex;justify-content:space-between;align-items:center}.ip-list .ip-item a[data-v-74e07c9b],.password-config .ip-item a[data-v-74e07c9b]{color:#c9c9c9}.ip-list .ip-item a[data-v-74e07c9b]:hover,.password-config .ip-item a[data-v-74e07c9b]:hover{color:#fff}.ip-list h3[data-v-74e07c9b],.password-config h3[data-v-74e07c9b]{font-weight:400}.ip-list input[data-v-74e07c9b],.password-config input[data-v-74e07c9b]{width:100%}.pure-radio[data-v-74e07c9b]{display:flex;align-items:center;gap:6px;margin-right:12px}.pure-form legend[data-v-b8486335]{font-size:120%;font-weight:700}.pure-form .pure-form-message.invalid[data-v-b8486335]{color:#c51515}.pure-form input[type=email][data-v-b8486335],.pure-form input[type=text][data-v-b8486335],.pure-form input[type=password][data-v-b8486335]{width:100%;margin:5px 0}.switch[data-v-e6a77079]{--switch-width: 36px;--switch-height: 18px;--switch-bg: rgb(131, 131, 131);--switch-checked-bg: #2ea44f;--switch-offset: calc((var(--switch-height) - var(--circle-diameter)) / 2);--switch-transition: all .2s cubic-bezier(.27, .2, .25, 1.51);--circle-diameter: 18px;--circle-bg: #fff;--circle-shadow: 1px 1px 2px rgba(146, 146, 146, .45);--circle-checked-shadow: -1px 1px 2px rgba(163, 163, 163, .45);--circle-transition: var(--switch-transition);--icon-transition: all .2s cubic-bezier(.27, .2, .25, 1.51);--icon-cross-color: var(--switch-bg);--icon-cross-size: 6px;--icon-checkmark-color: var(--switch-checked-bg);--icon-checkmark-size: 10px;--effect-width: calc(var(--circle-diameter) / 2);--effect-height: calc(var(--effect-width) / 2 - 1px);--effect-bg: var(--circle-bg);--effect-border-radius: 1px;--effect-transition: all .2s ease-in-out}.switch input[data-v-e6a77079]{display:none}.switch[data-v-e6a77079]{display:inline-block}.switch svg[data-v-e6a77079]{transition:var(--icon-transition);position:absolute;height:auto}.switch .checkmark[data-v-e6a77079]{width:var(--icon-checkmark-size);color:var(--icon-checkmark-color);transform:scale(0)}.switch .cross[data-v-e6a77079]{width:var(--icon-cross-size);color:var(--icon-cross-color)}.slider[data-v-e6a77079]{box-sizing:border-box;width:var(--switch-width);height:var(--switch-height);background:var(--switch-bg);border-radius:999px;display:flex;align-items:center;position:relative;transition:var(--switch-transition);cursor:pointer}.circle[data-v-e6a77079]{width:var(--circle-diameter);height:var(--circle-diameter);background:var(--circle-bg);border-radius:inherit;box-shadow:var(--circle-shadow);display:flex;align-items:center;justify-content:center;transition:var(--circle-transition);z-index:1;position:absolute;left:var(--switch-offset)}.slider[data-v-e6a77079]:before{content:\"\";position:absolute;width:var(--effect-width);height:var(--effect-height);left:calc(var(--switch-offset) + (var(--effect-width) / 2));background:var(--effect-bg);border-radius:var(--effect-border-radius);transition:var(--effect-transition)}.switch input:checked+.slider[data-v-e6a77079]{background:var(--switch-checked-bg)}.switch input:checked+.slider .checkmark[data-v-e6a77079]{transform:scale(1)}.switch input:checked+.slider .cross[data-v-e6a77079]{transform:scale(0)}.switch input:checked+.slider[data-v-e6a77079]:before{left:calc(100% - var(--effect-width) - (var(--effect-width) / 2) - var(--switch-offset))}.switch input:checked+.slider .circle[data-v-e6a77079]{left:calc(100% - var(--circle-diameter) - var(--switch-offset));box-shadow:var(--circle-checked-shadow)}.perferene-info[data-v-df99d35e]{padding:10px 20px}.perferene-info input[type=text][data-v-df99d35e]{max-width:450px;width:100%}.perferene-info textarea[data-v-df99d35e]{width:100%;line-height:1.5}.configure-groups[data-v-df99d35e]{margin-left:30px}.switch-wrapper[data-v-df99d35e]{display:flex;align-items:center;margin:10px 0}.pure-radio[data-v-df99d35e]{display:inline-block;margin-right:10px}.pure-radio[data-v-df99d35e] *{vertical-align:middle}.storage-tip[data-v-df99d35e]{color:#fff;background-color:#258346;border-radius:2px;padding:0 2px;font-size:8px;align-self:flex-start;display:block;font-family:monospace;line-height:1.5}.personal-info[data-v-24542578]{padding:10px 20px}.personal-info input[type=text][data-v-24542578]{max-width:450px;width:100%}.personal-info textarea[data-v-24542578]{width:100%;line-height:1.5}.perferene-info[data-v-2f56b548]{padding:10px 20px}.perferene-info input[type=text][data-v-2f56b548]{max-width:450px;width:100%}.perferene-info textarea[data-v-2f56b548]{width:100%;line-height:1.5}.configure-groups[data-v-2f56b548]{margin-left:30px}.switch-wrapper[data-v-2f56b548]{display:flex;align-items:center;margin:10px 0}.pure-radio[data-v-2f56b548]{display:inline-block;margin-right:10px}.pure-radio[data-v-2f56b548] *{vertical-align:middle}.storage-tip[data-v-2f56b548]{color:#fff;background-color:#258346;border-radius:2px;padding:0 2px;font-size:8px;align-self:flex-start;display:block;font-family:monospace;line-height:1.5}table[data-v-55e00938]{border:1px solid #ccc;border-collapse:collapse;margin:0;padding:0;width:100%}table tr[data-v-55e00938]{border:1px solid #ddd;padding:5px}table th[data-v-55e00938],table td[data-v-55e00938]{padding:10px;text-align:center}table th[data-v-55e00938]{font-size:14px;letter-spacing:1px;text-transform:uppercase}table[data-v-55e00938]{max-width:1300px;margin:16px auto;background-color:var(--bg-main-color)}.block-list[data-v-55e00938]{margin:30px auto;padding:15px;background-color:var(--bg-main-color);box-shadow:4px 4px 8px #0000001a}.block-list h1[data-v-55e00938]{border-left:#333 5px solid;padding-left:10px;margin:20px 10px}.twofa-card[data-v-289b4577]{width:100%;border:1px solid #e5e7eb;border-radius:14px;background:#ffffff80;padding:24px;box-sizing:border-box}.twofa-header[data-v-289b4577]{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.twofa-title[data-v-289b4577]{margin:0;font-size:20px;font-weight:600;color:#111827}.twofa-desc[data-v-289b4577]{margin:6px 0 0;font-size:14px;color:#6b7280}.twofa-badge[data-v-289b4577]{height:28px;padding:0 12px;border-radius:999px;font-size:13px;font-weight:500;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap}.twofa-badge.enabled[data-v-289b4577]{background:#dcfce7;color:#166534}.twofa-badge.disabled[data-v-289b4577]{background:#cc7817;color:#fff}.twofa-loading[data-v-289b4577]{margin-top:24px;font-size:14px;color:#6b7280}.twofa-section[data-v-289b4577]{margin-top:24px}.twofa-actions[data-v-289b4577]{margin-top:20px}.btn[data-v-289b4577]{height:40px;padding:0 16px;border:none;border-radius:10px;font-size:14px;font-weight:500;cursor:pointer;transition:background .2s,opacity .2s}.btn[data-v-289b4577]:disabled{opacity:.6;cursor:not-allowed}.btn-primary[data-v-289b4577]{background:#111827;color:#fff}.btn-primary[data-v-289b4577]:hover:not(:disabled){background:#1f2937}.btn-danger[data-v-289b4577]{background:#dc2626;color:#fff}.btn-danger[data-v-289b4577]:hover:not(:disabled){background:#b91c1c}.twofa-divider[data-v-289b4577]{height:1px;background:#e5e7eb;margin:28px 0}.twofa-setup[data-v-289b4577]{display:flex;flex-direction:column;gap:24px}.twofa-step[data-v-289b4577]{display:flex;align-items:flex-start;gap:16px}.step-index[data-v-289b4577]{width:28px;height:28px;border-radius:999px;background:#111827;color:#fff;font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:center;flex-shrink:0}.step-content[data-v-289b4577]{flex:1}.step-title[data-v-289b4577]{font-size:15px;font-weight:600;color:#111827}.step-desc[data-v-289b4577]{margin-top:4px;font-size:14px;color:#6b7280}.qrcode-wrapper[data-v-289b4577]{margin-top:16px;width:220px;height:220px;border:1px solid #e5e7eb;border-radius:12px;padding:12px;box-sizing:border-box;background:#fff}.secret-box[data-v-289b4577]{margin-top:12px;display:flex;align-items:center;gap:12px;padding:12px;border-radius:10px;background:#f9fafb;border:1px solid #e5e7eb}.secret-box code[data-v-289b4577]{flex:1;font-size:13px;color:#111827;word-break:break-all}.copy-btn[data-v-289b4577]{height:32px;padding:0 12px;border:1px solid #d1d5db;background:#fff;border-radius:8px;cursor:pointer;font-size:13px}.copy-btn[data-v-289b4577]:hover{background:#f3f4f6}.twofa-success[data-v-289b4577]{padding:14px 16px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:14px}.twofa-tip[data-v-289b4577]{padding:14px 16px;border-radius:10px;background:#f9fafb;border:1px solid #e5e7eb;font-size:14px;color:#4b5563}.twofa-error[data-v-289b4577]{margin-top:16px;padding:14px 16px;border-radius:12px;border:1px solid #fecaca;background:#fef2f2}.twofa-error-content[data-v-289b4577]{display:flex;align-items:center;justify-content:space-between;gap:12px}.twofa-error-text[data-v-289b4577]{color:#991b1b;font-size:14px}.twofa-error-btn[data-v-289b4577]{height:32px;padding:0 12px;border:none;border-radius:8px;background:#dc2626;color:#fff;font-size:13px;cursor:pointer}.twofa-error-btn[data-v-289b4577]:hover{background:#b91c1c}.password-wrapper[data-v-289b4577]{margin-bottom:12px}.password-input[data-v-289b4577]{width:100%;height:40px;border:1px solid #d1d5db;border-radius:10px;padding:0 12px;font-size:14px;box-sizing:border-box;background:#fff}.password-input[data-v-289b4577]:focus{outline:none;border-color:#111827}.head-container[data-v-b2c10319]{height:150px;padding:0 20px;margin-top:20px;margin-bottom:20px;border-radius:9px;display:flex;align-items:center;background-color:var(--glass-color);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);box-shadow:#0000001a 0 4px 6px -1px,#0000000f 0 2px 4px -1px}@media screen and (max-width:500px){.head-container[data-v-b2c10319]{margin:20px 4px;box-shadow:#3c40434d 0 1px 2px,#3c404326 0 1px 3px 1px}}.head-container .avatar-wrapper[data-v-b2c10319]{position:relative}.head-container .avatar-wrapper .setting-icon[data-v-b2c10319]{position:absolute;right:-10px;bottom:-10px;width:50px;height:50px}.head-container .word[data-v-b2c10319]{padding-left:14px;font-size:18px;line-height:1.2;color:var(--text-color)}.head-container .username[data-v-b2c10319]{font-size:28px}.avatar[data-v-b2c10319]{border-radius:9px;max-width:100px;box-shadow:0 0 4px #00000003}.selector[data-v-b2c10319]{padding:20px;background-color:var(--glass-color);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);border-radius:9px;color:var(--text-color);margin-bottom:10px;display:flex;position:relative;overflow:hidden;box-shadow:#0000001a 0 4px 6px -1px,#0000000f 0 2px 4px -1px}@media screen and (max-width:500px){.selector[data-v-b2c10319]{margin:0 4px;box-shadow:#3c40434d 0 1px 2px,#3c404326 0 1px 3px 1px}}.selector .selector-left-side[data-v-b2c10319]{display:flex;margin-right:30px}@media screen and (max-width:500px){.selector .selector-left-side[data-v-b2c10319]{position:absolute;height:100%;left:0}}.selector .selector-item-wrapper[data-v-b2c10319]{padding-right:10px;border-right:1px solid rgba(0,0,0,.1);display:block}@media screen and (max-width:500px){.selector .selector-item-wrapper[data-v-b2c10319]{padding-left:20px;background-color:#f2f2f2}.dark-layout .selector .selector-item-wrapper[data-v-b2c10319]{background-color:#5e5f61}}.selector .selector-right-side[data-v-b2c10319]{flex:1}.selector .expend-left[data-v-b2c10319]{margin-top:60px;height:100px;line-height:100px;padding:0 5px;background-color:#0000ff0d;align-self:stretch;border-bottom-right-radius:8px;border-top-right-radius:8px;cursor:pointer;display:none}@media screen and (max-width:500px){.selector .expend-left[data-v-b2c10319]{display:block}}.selector .select-item[data-v-b2c10319]{display:block;padding:10px 0;margin-right:30px;word-break:keep-all;font-size:1.1rem;cursor:pointer;border-bottom:1px solid transparent}@media screen and (max-width:500px){.selector .select-item[data-v-b2c10319]{padding:5px 0;margin-right:15px}}.selector .select-item[data-v-b2c10319]:hover{color:#2b5b38}.selector .selected[data-v-b2c10319]{color:#2ea44f}.selector .hr[data-v-b2c10319]{border-top:1px solid #080845}.fade-enter-active[data-v-b2c10319],.fade-leave-active[data-v-b2c10319]{transition:opacity .5s}.fade-enter[data-v-b2c10319],.fade-leave-to[data-v-b2c10319]{opacity:0}#user-setting-panel .contact-form .pure-button{background-color:#d9d9d9}#user-setting-panel .grecaptcha-badge{visibility:hidden}#user-setting-panel .pure-form legend{border-bottom:none}#login-panel legend[data-v-32bfd903]{font-weight:700;font-size:1.4rem}#login-panel label[data-v-32bfd903]{margin:5px 0}#login-panel input[data-v-32bfd903]{width:100%;margin:10px 0}#login-panel .login-btn-group[data-v-32bfd903]{display:flex;align-items:center;justify-content:space-between}\n";
  const NS_PURE = "/*!\nPure v3.0.0\nCopyright 2013 Yahoo!\nLicensed under the BSD License.\nhttps://github.com/pure-css/pure/blob/master/LICENSE\n*/\n/*!\nnormalize.css v | MIT License | https://necolas.github.io/normalize.css/\nCopyright (c) Nicolas Gallagher and Jonathan Neal\n*/\n/*! normalize.css v8.0.1 | MIT License | github.com/necolas/normalize.css */html{line-height:1.15;-webkit-text-size-adjust:100%}body{margin:0}main{display:block}h1{font-size:2em;margin:.67em 0}hr{box-sizing:content-box;height:0;overflow:visible}pre{font-family:monospace,monospace;font-size:1em}a{background-color:transparent}abbr[title]{border-bottom:none;text-decoration:underline;-webkit-text-decoration:underline dotted;text-decoration:underline dotted}b,strong{font-weight:bolder}code,kbd,samp{font-family:monospace,monospace;font-size:1em}small{font-size:80%}sub,sup{font-size:75%;line-height:0;position:relative;vertical-align:baseline}sub{bottom:-.25em}sup{top:-.5em}img{border-style:none}button,input,optgroup,select,textarea{font-family:inherit;font-size:100%;line-height:1.15;margin:0}button,input{overflow:visible}button,select{text-transform:none}[type=button],[type=reset],[type=submit],button{-webkit-appearance:button}[type=button]::-moz-focus-inner,[type=reset]::-moz-focus-inner,[type=submit]::-moz-focus-inner,button::-moz-focus-inner{border-style:none;padding:0}[type=button]:-moz-focusring,[type=reset]:-moz-focusring,[type=submit]:-moz-focusring,button:-moz-focusring{outline:1px dotted ButtonText}fieldset{padding:.35em .75em .625em}legend{box-sizing:border-box;color:inherit;display:table;max-width:100%;padding:0;white-space:normal}progress{vertical-align:baseline}textarea{overflow:auto}[type=checkbox],[type=radio]{box-sizing:border-box;padding:0}[type=number]::-webkit-inner-spin-button,[type=number]::-webkit-outer-spin-button{height:auto}[type=search]{-webkit-appearance:textfield;outline-offset:-2px}[type=search]::-webkit-search-decoration{-webkit-appearance:none}::-webkit-file-upload-button{-webkit-appearance:button;font:inherit}details{display:block}summary{display:list-item}template{display:none}[hidden]{display:none}html{font-family:sans-serif}.hidden,[hidden]{display:none!important}.pure-img{max-width:100%;height:auto;display:block}.pure-g{display:flex;flex-flow:row wrap;align-content:flex-start}.pure-u{display:inline-block;vertical-align:top}.pure-u-1,.pure-u-1-1,.pure-u-1-12,.pure-u-1-2,.pure-u-1-24,.pure-u-1-3,.pure-u-1-4,.pure-u-1-5,.pure-u-1-6,.pure-u-1-8,.pure-u-10-24,.pure-u-11-12,.pure-u-11-24,.pure-u-12-24,.pure-u-13-24,.pure-u-14-24,.pure-u-15-24,.pure-u-16-24,.pure-u-17-24,.pure-u-18-24,.pure-u-19-24,.pure-u-2-24,.pure-u-2-3,.pure-u-2-5,.pure-u-20-24,.pure-u-21-24,.pure-u-22-24,.pure-u-23-24,.pure-u-24-24,.pure-u-3-24,.pure-u-3-4,.pure-u-3-5,.pure-u-3-8,.pure-u-4-24,.pure-u-4-5,.pure-u-5-12,.pure-u-5-24,.pure-u-5-5,.pure-u-5-6,.pure-u-5-8,.pure-u-6-24,.pure-u-7-12,.pure-u-7-24,.pure-u-7-8,.pure-u-8-24,.pure-u-9-24{display:inline-block;letter-spacing:normal;word-spacing:normal;vertical-align:top;text-rendering:auto}.pure-u-1-24{width:4.1667%}.pure-u-1-12,.pure-u-2-24{width:8.3333%}.pure-u-1-8,.pure-u-3-24{width:12.5%}.pure-u-1-6,.pure-u-4-24{width:16.6667%}.pure-u-1-5{width:20%}.pure-u-5-24{width:20.8333%}.pure-u-1-4,.pure-u-6-24{width:25%}.pure-u-7-24{width:29.1667%}.pure-u-1-3,.pure-u-8-24{width:33.3333%}.pure-u-3-8,.pure-u-9-24{width:37.5%}.pure-u-2-5{width:40%}.pure-u-10-24,.pure-u-5-12{width:41.6667%}.pure-u-11-24{width:45.8333%}.pure-u-1-2,.pure-u-12-24{width:50%}.pure-u-13-24{width:54.1667%}.pure-u-14-24,.pure-u-7-12{width:58.3333%}.pure-u-3-5{width:60%}.pure-u-15-24,.pure-u-5-8{width:62.5%}.pure-u-16-24,.pure-u-2-3{width:66.6667%}.pure-u-17-24{width:70.8333%}.pure-u-18-24,.pure-u-3-4{width:75%}.pure-u-19-24{width:79.1667%}.pure-u-4-5{width:80%}.pure-u-20-24,.pure-u-5-6{width:83.3333%}.pure-u-21-24,.pure-u-7-8{width:87.5%}.pure-u-11-12,.pure-u-22-24{width:91.6667%}.pure-u-23-24{width:95.8333%}.pure-u-1,.pure-u-1-1,.pure-u-24-24,.pure-u-5-5{width:100%}.pure-button{display:inline-block;line-height:normal;white-space:nowrap;vertical-align:middle;text-align:center;cursor:pointer;-webkit-user-drag:none;-webkit-user-select:none;user-select:none;box-sizing:border-box}.pure-button::-moz-focus-inner{padding:0;border:0}.pure-button-group{letter-spacing:-.31em;text-rendering:optimizespeed}.opera-only :-o-prefocus,.pure-button-group{word-spacing:-0.43em}.pure-button-group .pure-button{letter-spacing:normal;word-spacing:normal;vertical-align:top;text-rendering:auto}.pure-button{font-family:inherit;font-size:100%;padding:.5em 1em;color:rgba(0,0,0,.8);border:none transparent;background-color:#e6e6e6;text-decoration:none;border-radius:2px}.pure-button-hover,.pure-button:focus,.pure-button:hover{background-image:linear-gradient(transparent,rgba(0,0,0,.05) 40%,rgba(0,0,0,.1))}.pure-button:focus{outline:0}.pure-button-active,.pure-button:active{box-shadow:0 0 0 1px rgba(0,0,0,.15) inset,0 0 6px rgba(0,0,0,.2) inset;border-color:#000}.pure-button-disabled,.pure-button-disabled:active,.pure-button-disabled:focus,.pure-button-disabled:hover,.pure-button[disabled]{border:none;background-image:none;opacity:.4;cursor:not-allowed;box-shadow:none;pointer-events:none}.pure-button-hidden{display:none}.pure-button-primary,.pure-button-selected,a.pure-button-primary,a.pure-button-selected{background-color:#0078e7;color:#fff}.pure-button-group .pure-button{margin:0;border-radius:0;border-right:1px solid rgba(0,0,0,.2)}.pure-button-group .pure-button:first-child{border-top-left-radius:2px;border-bottom-left-radius:2px}.pure-button-group .pure-button:last-child{border-top-right-radius:2px;border-bottom-right-radius:2px;border-right:none}.pure-form input[type=color],.pure-form input[type=date],.pure-form input[type=datetime-local],.pure-form input[type=datetime],.pure-form input[type=email],.pure-form input[type=month],.pure-form input[type=number],.pure-form input[type=password],.pure-form input[type=search],.pure-form input[type=tel],.pure-form input[type=text],.pure-form input[type=time],.pure-form input[type=url],.pure-form input[type=week],.pure-form select,.pure-form textarea{padding:.5em .6em;display:inline-block;border:1px solid #ccc;box-shadow:inset 0 1px 3px #ddd;border-radius:4px;vertical-align:middle;box-sizing:border-box}.pure-form input:not([type]){padding:.5em .6em;display:inline-block;border:1px solid #ccc;box-shadow:inset 0 1px 3px #ddd;border-radius:4px;box-sizing:border-box}.pure-form input[type=color]{padding:.2em .5em}.pure-form input[type=color]:focus,.pure-form input[type=date]:focus,.pure-form input[type=datetime-local]:focus,.pure-form input[type=datetime]:focus,.pure-form input[type=email]:focus,.pure-form input[type=month]:focus,.pure-form input[type=number]:focus,.pure-form input[type=password]:focus,.pure-form input[type=search]:focus,.pure-form input[type=tel]:focus,.pure-form input[type=text]:focus,.pure-form input[type=time]:focus,.pure-form input[type=url]:focus,.pure-form input[type=week]:focus,.pure-form select:focus,.pure-form textarea:focus{outline:0;border-color:#2ea44f}.pure-form input:not([type]):focus{outline:0;border-color:#2ea44f}.pure-form input[type=checkbox]:focus,.pure-form input[type=file]:focus,.pure-form input[type=radio]:focus{outline:thin solid #2ea44f;outline:1px auto #2ea44f}.pure-form .pure-checkbox,.pure-form .pure-radio{margin:.5em 0;display:block}.pure-form input[type=color][disabled],.pure-form input[type=date][disabled],.pure-form input[type=datetime-local][disabled],.pure-form input[type=datetime][disabled],.pure-form input[type=email][disabled],.pure-form input[type=month][disabled],.pure-form input[type=number][disabled],.pure-form input[type=password][disabled],.pure-form input[type=search][disabled],.pure-form input[type=tel][disabled],.pure-form input[type=text][disabled],.pure-form input[type=time][disabled],.pure-form input[type=url][disabled],.pure-form input[type=week][disabled],.pure-form select[disabled],.pure-form textarea[disabled]{cursor:not-allowed;background-color:#eaeded;color:#cad2d3}.pure-form input:not([type])[disabled]{cursor:not-allowed;background-color:#eaeded;color:#cad2d3}.pure-form input[readonly],.pure-form select[readonly],.pure-form textarea[readonly]{background-color:#eee;color:#777;border-color:#ccc}.pure-form input:focus:invalid,.pure-form select:focus:invalid,.pure-form textarea:focus:invalid{color:#b94a48;border-color:#e9322d}.pure-form input[type=checkbox]:focus:invalid:focus,.pure-form input[type=file]:focus:invalid:focus,.pure-form input[type=radio]:focus:invalid:focus{outline-color:#e9322d}.pure-form select{height:2.25em;border:1px solid #ccc;background-color:#fff}.pure-form select[multiple]{height:auto}.pure-form label{margin:.5em 0 .2em}.pure-form fieldset{margin:0;padding:.35em 0 .75em;border:0}.pure-form legend{display:block;width:100%;padding:.3em 0;margin-bottom:.3em;color:#333;border-bottom:1px solid #e5e5e5}.pure-form-stacked input[type=color],.pure-form-stacked input[type=date],.pure-form-stacked input[type=datetime-local],.pure-form-stacked input[type=datetime],.pure-form-stacked input[type=email],.pure-form-stacked input[type=file],.pure-form-stacked input[type=month],.pure-form-stacked input[type=number],.pure-form-stacked input[type=password],.pure-form-stacked input[type=search],.pure-form-stacked input[type=tel],.pure-form-stacked input[type=text],.pure-form-stacked input[type=time],.pure-form-stacked input[type=url],.pure-form-stacked input[type=week],.pure-form-stacked label,.pure-form-stacked select,.pure-form-stacked textarea{display:block;margin:.25em 0}.pure-form-stacked input:not([type]){display:block;margin:.25em 0}.pure-form-aligned input,.pure-form-aligned select,.pure-form-aligned textarea,.pure-form-message-inline{display:inline-block;vertical-align:middle}.pure-form-aligned textarea{vertical-align:top}.pure-form-aligned .pure-control-group{margin-bottom:.5em}.pure-form-aligned .pure-control-group label{text-align:right;display:inline-block;vertical-align:middle;width:10em;margin:0 1em 0 0}.pure-form-aligned .pure-controls{margin:1.5em 0 0 11em}.pure-form .pure-input-rounded,.pure-form input.pure-input-rounded{border-radius:2em;padding:.5em 1em}.pure-form .pure-group fieldset{margin-bottom:10px}.pure-form .pure-group input,.pure-form .pure-group textarea{display:block;padding:10px;margin:0 0 -1px;border-radius:0;position:relative;top:-1px}.pure-form .pure-group input:focus,.pure-form .pure-group textarea:focus{z-index:3}.pure-form .pure-group input:first-child,.pure-form .pure-group textarea:first-child{top:1px;border-radius:4px 4px 0 0;margin:0}.pure-form .pure-group input:first-child:last-child,.pure-form .pure-group textarea:first-child:last-child{top:1px;border-radius:4px;margin:0}.pure-form .pure-group input:last-child,.pure-form .pure-group textarea:last-child{top:-2px;border-radius:0 0 4px 4px;margin:0}.pure-form .pure-group button{margin:.35em 0}.pure-form .pure-input-1{width:100%}.pure-form .pure-input-3-4{width:75%}.pure-form .pure-input-2-3{width:66%}.pure-form .pure-input-1-2{width:50%}.pure-form .pure-input-1-3{width:33%}.pure-form .pure-input-1-4{width:25%}.pure-form-message-inline{display:inline-block;padding-left:.3em;color:#666;vertical-align:middle;font-size:.875em}.pure-form-message{display:block;color:#666;font-size:.875em}@media only screen and (max-width :480px){.pure-form button[type=submit]{margin:.7em 0 0}.pure-form input:not([type]),.pure-form input[type=color],.pure-form input[type=date],.pure-form input[type=datetime-local],.pure-form input[type=datetime],.pure-form input[type=email],.pure-form input[type=month],.pure-form input[type=number],.pure-form input[type=password],.pure-form input[type=search],.pure-form input[type=tel],.pure-form input[type=text],.pure-form input[type=time],.pure-form input[type=url],.pure-form input[type=week],.pure-form label{margin-bottom:.3em;display:block}.pure-group input:not([type]),.pure-group input[type=color],.pure-group input[type=date],.pure-group input[type=datetime-local],.pure-group input[type=datetime],.pure-group input[type=email],.pure-group input[type=month],.pure-group input[type=number],.pure-group input[type=password],.pure-group input[type=search],.pure-group input[type=tel],.pure-group input[type=text],.pure-group input[type=time],.pure-group input[type=url],.pure-group input[type=week]{margin-bottom:0}.pure-form-aligned .pure-control-group label{margin-bottom:.3em;text-align:left;display:block;width:100%}.pure-form-aligned .pure-controls{margin:1.5em 0 0 0}.pure-form-message,.pure-form-message-inline{display:block;font-size:.75em;padding:.2em 0 .8em}}.pure-menu{box-sizing:border-box}.pure-menu-fixed{position:fixed;left:0;top:0;z-index:3}.pure-menu-item,.pure-menu-list{position:relative}.pure-menu-list{list-style:none;margin:0;padding:0}.pure-menu-item{padding:0;margin:0;height:100%}.pure-menu-heading,.pure-menu-link{display:block;text-decoration:none;white-space:nowrap}.pure-menu-horizontal{width:100%;white-space:nowrap}.pure-menu-horizontal .pure-menu-list{display:inline-block}.pure-menu-horizontal .pure-menu-heading,.pure-menu-horizontal .pure-menu-item,.pure-menu-horizontal .pure-menu-separator{display:inline-block;vertical-align:middle}.pure-menu-item .pure-menu-item{display:block}.pure-menu-children{display:none;position:absolute;left:100%;top:0;margin:0;padding:0;z-index:3}.pure-menu-horizontal .pure-menu-children{left:0;top:auto;width:inherit}.pure-menu-active>.pure-menu-children,.pure-menu-allow-hover:hover>.pure-menu-children{display:block;position:absolute}.pure-menu-has-children>.pure-menu-link:after{padding-left:.5em;content:\"\\25B8\";font-size:small}.pure-menu-horizontal .pure-menu-has-children>.pure-menu-link:after{content:\"\\25BE\"}.pure-menu-scrollable{overflow-y:scroll;overflow-x:hidden}.pure-menu-scrollable .pure-menu-list{display:block}.pure-menu-horizontal.pure-menu-scrollable .pure-menu-list{display:inline-block}.pure-menu-horizontal.pure-menu-scrollable{white-space:nowrap;overflow-y:hidden;overflow-x:auto;padding:.5em 0}.pure-menu-horizontal .pure-menu-children .pure-menu-separator,.pure-menu-separator{background-color:#ccc;height:1px;margin:.3em 0}.pure-menu-horizontal .pure-menu-separator{width:1px;height:1.3em;margin:0 .3em}.pure-menu-horizontal .pure-menu-children .pure-menu-separator{display:block;width:auto}.pure-menu-heading{text-transform:uppercase;color:#565d64}.pure-menu-link{color:#777}.pure-menu-children{background-color:#fff}.pure-menu-heading,.pure-menu-link{padding:.5em 1em}.pure-menu-disabled{opacity:.5}.pure-menu-disabled .pure-menu-link:hover{background-color:transparent;cursor:default}.pure-menu-active>.pure-menu-link,.pure-menu-link:focus,.pure-menu-link:hover{background-color:#eee}.pure-menu-selected>.pure-menu-link,.pure-menu-selected>.pure-menu-link:visited{color:#000}.pure-table{border-collapse:collapse;border-spacing:0;empty-cells:show;border:1px solid #cbcbcb}.pure-table caption{color:#000;font:italic 85%/1 arial,sans-serif;padding:1em 0;text-align:center}.pure-table td,.pure-table th{border-left:1px solid #cbcbcb;border-width:0 0 0 1px;font-size:inherit;margin:0;overflow:visible;padding:.5em 1em}.pure-table thead{background-color:#e0e0e0;color:#000;text-align:left;vertical-align:bottom}.pure-table td{background-color:transparent}.pure-table-odd td{background-color:#f2f2f2}.pure-table-striped tr:nth-child(2n-1) td{background-color:#f2f2f2}.pure-table-bordered td{border-bottom:1px solid #cbcbcb}.pure-table-bordered tbody>tr:last-child>td{border-bottom-width:0}.pure-table-horizontal td,.pure-table-horizontal th{border-width:0 0 1px 0;border-bottom:1px solid #cbcbcb}.pure-table-horizontal tbody>tr:last-child>td{border-bottom-width:0}";
  const NS_SPRITE = "<svg aria-hidden=\"true\" data-nsk style=\"position:absolute;width:0;height:0;overflow:hidden\"><symbol id=\"nsk-search\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M21 38c9.389 0 17-7.611 17-17S30.389 4 21 4 4 11.611 4 21s7.611 17 17 17Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M26.657 14.343A7.975 7.975 0 0 0 21 12a7.975 7.975 0 0 0-5.657 2.343m17.879 18.879 8.485 8.485\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-sun-one\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24 37c7.18 0 13-5.82 13-13s-5.82-13-13-13-13 5.82-13 13 5.82 13 13 13Z\" data-follow-stroke=\"currentColor\"></path><path fill=\"currentColor\" d=\"M24 6a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm14.5 6a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm6 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-6 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM24 47a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM9.5 41a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-6-14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm6-14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z\" data-follow-fill=\"currentColor\"></path></symbol><symbol id=\"nsk-moon\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M28.053 4.41c-5.47 1.427-9.508 6.4-9.508 12.317 0 7.03 5.699 12.727 12.728 12.727 5.916 0 10.89-4.037 12.316-9.507A20.05 20.05 0 0 1 44 24c0 11.046-8.954 20-20 20S4 35.046 4 24 12.954 4 24 4c1.389 0 2.744.141 4.053.41Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-hamburger-button-6d5mjlk8\" viewBox=\"0 0 48 48\" fill=\"none\"><path data-follow-stroke=\"#fff\" d=\"M7.95 11.95h32m-32 12h32m-32 12h32\" stroke=\"#fff\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></symbol><symbol id=\"nsk-user\" viewBox=\"0 0 48 48\" fill=\"none\"><circle stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" r=\"8\" cy=\"12\" cx=\"24\" data-follow-stroke=\"currentColor\"></circle><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M42 44c0-9.941-8.059-18-18-18S6 34.059 6 44\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-eyes\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24 41c9.941 0 18-8.322 18-14 0-5.678-8.059-14-18-14S6 21.328 6 27c0 5.672 8.059 14 18 14Z\" clip-rule=\"evenodd\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24 33a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m13.264 11.266 2.594 3.62m19.767-3.176-2.595 3.62M24.009 7v6\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-comments\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M33 38H22v-8h14v-8h8v16h-5l-3 3-3-3Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M4 6h32v24H17l-4 4-4-4H4V6Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M12 22h6m-6-8h12\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-lightning\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M19 4h18L26 18h15L17 44l5-19H8L19 4Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-pin\" viewBox=\"0 0 48 48\" fill=\"none\"><g clip-path=\"url(#92bc0__a)\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M10.696 17.504c2.639-2.638 5.774-2.565 9.182-.696L32.62 9.745l-.721-4.958L43.213 16.1l-4.947-.71-7.074 12.73c1.783 3.638 1.942 6.544-.697 9.182l-7.778-7.778L6.443 41.556l11.995-16.31-7.742-7.742Z\" data-follow-stroke=\"currentColor\"></path></g><defs><clipPath id=\"92bc0__a\"><path fill=\"currentColor\" d=\"M0 0h48v48H0z\" data-follow-fill=\"currentColor\"></path></clipPath></defs></symbol><symbol id=\"nsk-all-application-73gj9dff\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M18 6H8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2Zm0 22H8a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V30a2 2 0 0 0-2-2ZM40 6H30a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2Zm0 22H30a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V30a2 2 0 0 0-2-2Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-tea\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M11 18.167c0-.092.075-.167.167-.167h23.666c.092 0 .167.075.167.167V30c0 6.627-5.373 12-12 12s-12-5.373-12-12V18.167Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M35 30a6 6 0 0 0 0-12\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M11 8v3m24-3v3M23 5v6\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-formula\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m40 9-3-3H8l18 18L8 42h29l3-3\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-receiver\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M9.858 38.142c7.81 7.81 20.474 7.81 28.284 0L9.858 9.858c-7.81 7.81-7.81 20.474 0 28.284ZM33.9 33.9l5.27-21.986M24 24l13.172-13.172M14.1 14.1l21.986-5.27M44 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-dashboard-one\" viewBox=\"0 0 49 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24.778 7c-11.046 0-20 8.954-20 20 0 5.23 1.713 10.436 5 14h30c3.286-3.564 5-8.77 5-14 0-11.046-8.954-20-20-20Z\" data-follow-stroke=\"currentColor\"></path><circle stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" r=\"4\" cy=\"30\" cx=\"24.778\" data-follow-stroke=\"currentColor\"></circle><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24.778 20v6m0-14v2m-15 14h2m2-10 1.414 1.414M37.778 28h2m-5-8.586L36.192 18\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-dollar\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24 2v44M35 6H20a9 9 0 1 0 0 18m-7 18h15a9 9 0 1 0 0-18h-8\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-car\" viewBox=\"0 0 48 48\" fill=\"none\"><path fill=\"currentColor\" d=\"M13.5 32a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm21 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z\" clip-rule=\"evenodd\" fill-rule=\"evenodd\" data-follow-fill=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M7 37a3 3 0 0 1-3-3v-9.29a6 6 0 0 1 3.319-5.368l.682-.34 2.31-9.91A4 4 0 0 1 14.205 6h19.688a4 4 0 0 1 3.904 3.128l2.205 9.873.68.34A6 6 0 0 1 44 24.709V34a3 3 0 0 1-3 3h-1.997v1A4.001 4.001 0 0 1 31 38v-1H17v1a4 4 0 1 1-8 0v-1H7Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M14 22h20l-1.652-7.434A2 2 0 0 0 30.396 13H17.604a2 2 0 0 0-1.952 1.566L14 22Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-hold-interface\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m20 33 6 2s15-3 17-3 2 2 0 4-9 8-15 8-10-3-14-3H4\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M4 29c2-2 6-5 10-5s13.5 4 15 6-3 5-3 5\" data-follow-stroke=\"currentColor\"></path><rect stroke-width=\"4\" stroke=\"currentColor\" rx=\"3\" height=\"6\" width=\"16\" y=\"15\" x=\"26\" data-follow-stroke=\"currentColor\"></rect><path stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M26 9h16\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-oval-love-two\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M23.784 10.372c-5.11-4.56-11.14-6.225-15.526-3.692C2.04 10.27 1.477 20.934 7 30.5c3.63 6.29 8.989 10.538 14 11.69\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M18.258 17.5c-5.523 9.566-4.96 20.23 1.258 23.82s15.736-1.254 21.259-10.82 4.96-20.23-1.259-23.82C33.3 3.09 23.781 7.934 18.258 17.5Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-terminal\" viewBox=\"0 0 48 48\" fill=\"none\"><rect stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" rx=\"2\" height=\"32\" width=\"40\" y=\"8\" x=\"4\" data-follow-stroke=\"currentColor\"></rect><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m12 18 7 6-7 6m11 2h13\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-pic-one\" viewBox=\"0 0 48 48\" fill=\"none\"><circle stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" r=\"20\" cy=\"24\" cx=\"24\" data-follow-stroke=\"currentColor\"></circle><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m9 37 8-9 16 13\" data-follow-stroke=\"currentColor\"></path><circle stroke-width=\"4\" stroke=\"currentColor\" r=\"4\" cy=\"17\" cx=\"18\" data-follow-stroke=\"currentColor\"></circle><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m24 33 8-10 10 8\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-face-recognition\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M33 5h8a2 2 0 0 1 2 2v8m0 18v8a2 2 0 0 1-2 2h-8m-18 0H7a2 2 0 0 1-2-2v-8m0-18V7a2 2 0 0 1 2-2h8\" data-follow-stroke=\"currentColor\"></path><path stroke-width=\"4\" stroke=\"currentColor\" d=\"M24 38c6.627 0 12-6.268 12-14s-5.373-14-12-14-12 6.268-12 14 5.373 14 12 14Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M6 24h36m-21.93 6.106c1.267.937 2.577 1.405 3.93 1.405 1.352 0 2.698-.468 4.038-1.405\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-experiment\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M12 4h24\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m10.777 30 7.242-14.961V4h12.01v11.039L37.245 30\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M7.794 43.673a3.273 3.273 0 0 1-1.52-4.372L10.777 30S18 35 24 30c6-5 13.246 0 13.246 0l4.49 9.305A3.273 3.273 0 0 1 38.787 44H9.22c-.494 0-.981-.112-1.426-.327Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-texture\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m12 6-6 6m36 24-6 6M22 6 6 22M32 6 6 32M42 6 6 42m36-26L16 42m26-16L26 42\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-announcement\" viewBox=\"0 0 48 48\" fill=\"none\"><rect stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" rx=\"2\" height=\"26\" width=\"40\" y=\"15\" x=\"4\" data-follow-stroke=\"currentColor\"></rect><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m24 7-8 8h16l-8-8ZM12 24h18m-18 8h8\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-school\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M4 33a2 2 0 0 1 2-2h6v-7l12-8 12 8v7h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4V33Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24 6v10\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M36 12V6s-1.5 3-6 0-6 0-6 0v6s1.5-3 6 0 6 0 6 0Zm-8 32V31h-8v13m-2 0h12\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-rocket-one\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m20.906 6.063 1.43-.954a3 3 0 0 1 3.328 0l1.43.954A20 20 0 0 1 36 22.703V33H12V22.704a20 20 0 0 1 8.906-16.641Z\" data-follow-stroke=\"currentColor\"></path><circle stroke-width=\"4\" stroke=\"currentColor\" r=\"6\" cy=\"20\" cx=\"24\" data-follow-stroke=\"currentColor\"></circle><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m12 22-6 6.217V33h36v-4.783L36 22M24 38v6m-8-4v2m16-2v2\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-diamonds\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M12 8h24l8 10-20 24L4 18l8-10ZM4 18h40M24 42l-8-24m8 24 8-24\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m8 13-4 5 20 24 20-24-4-5\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-balance-two\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m16 22-6-10-6 10\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M10 28a6 6 0 0 0 6-6H4a6 6 0 0 0 6 6Z\" clip-rule=\"evenodd\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m44 22-6-10-6 10\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M38 28a6 6 0 0 0 6-6H32a6 6 0 0 0 6 6Z\" clip-rule=\"evenodd\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24 6v36M10 12h28m-28 0h28m0 30H10\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-optimize\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m19 8 9 8 10.032-5.89L33 21l9 8-12-1-4.5 10L23 27l-12-1 10.508-6.35L19 8Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M8 42.02 23 27\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-key\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M22.868 24.298a9.865 9.865 0 0 1 2.63 9.588 9.926 9.926 0 0 1-7.066 7.028 9.988 9.988 0 0 1-9.638-2.615 9.863 9.863 0 0 1 .121-13.878c3.839-3.82 10.046-3.873 13.951-.121l.002-.002Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M23 24 40 7\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m30.305 16.9 5.429 5.4 6.333-6.3-5.428-5.4-6.334 6.3Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-cooperative-handshake\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m24 40 12-12-4 4-4 4-4 4Zm0 0L4 20 16 8l8 8\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M17 23 32 8l12 12-8 8-8-8-6 6-5-3Zm0 0 7-7m4 20-3-3m7-1-3-3\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-link\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24.707 9.565 9.858 24.415a9 9 0 0 0 0 12.727v0a9 9 0 0 0 12.728 0l17.678-17.677a6 6 0 0 0 0-8.486v0a6 6 0 0 0-8.486 0L14.101 28.657a3 3 0 0 0 0 4.243v0a3 3 0 0 0 4.242 0l14.85-14.85\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-good-one\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m35.911 41.544 5.37-19A2 2 0 0 0 39.356 20H27.875a1.094 1.094 0 0 1-1.066-1.34l.5-2.164c.458-1.985.605-4.03.436-6.06l-.092-1.103A5.02 5.02 0 0 0 26.2 6.2 4.096 4.096 0 0 0 23.304 5h-.24c-.657 0-1.262.356-1.58.93l-2.659 4.785a12.962 12.962 0 0 1-5.124 5.085l-6.659 3.63A2 2 0 0 0 6 21.188V41a2 2 0 0 0 2 2h25.987a2 2 0 0 0 1.924-1.456Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-chicken-leg\" viewBox=\"0 0 48 48\" fill=\"none\"><g clip-path=\"url(#8f523__a)\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M33.375 33.874c4.242-4.242 1.414-18.384-4.95-24.748-2.828-2.829-10.96-8.84-19.799 0-8.839 8.838-2.828 16.97 0 19.799 6.364 6.364 20.506 9.192 24.749 4.95Z\" data-follow-stroke=\"currentColor\"></path><path stroke-width=\"4\" stroke=\"currentColor\" d=\"m41 41-7-7\" data-follow-stroke=\"currentColor\"></path><circle fill=\"currentColor\" transform=\"rotate(135 42.193 40.071)\" r=\"2.5\" cy=\"40.071\" cx=\"42.193\" data-follow-fill=\"currentColor\"></circle><circle fill=\"currentColor\" transform=\"rotate(135 40.072 42.192)\" r=\"2.5\" cy=\"42.192\" cx=\"40.072\" data-follow-fill=\"currentColor\"></circle><circle fill=\"currentColor\" r=\"2\" cy=\"18\" cx=\"17\" data-follow-fill=\"currentColor\"></circle><circle fill=\"currentColor\" r=\"2\" cy=\"21\" cx=\"12\" data-follow-fill=\"currentColor\"></circle><circle fill=\"currentColor\" r=\"2\" cy=\"24\" cx=\"17\" data-follow-fill=\"currentColor\"></circle></g><defs><clipPath id=\"8f523__a\"><path fill=\"currentColor\" d=\"M0 0h48v48H0z\" data-follow-fill=\"currentColor\"></path></clipPath></defs></symbol><symbol id=\"nsk-bad-one\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m35.911 6.456 5.37 19A2 2 0 0 1 39.356 28H27.875c-.704 0-1.224.654-1.066 1.34l.5 2.164c.458 1.985.605 4.03.436 6.06l-.092 1.103A5.02 5.02 0 0 1 26.2 41.8a4.096 4.096 0 0 1-2.896 1.2h-.24a1.809 1.809 0 0 1-1.58-.93l-2.659-4.785a12.962 12.962 0 0 0-5.124-5.084l-6.659-3.633A2 2 0 0 1 6 26.814V7a2 2 0 0 1 2-2h25.987a2 2 0 0 1 1.924 1.456Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-star-6negdgdk\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m23.999 5-6.113 12.478L4 19.49l10.059 9.834L11.654 43 24 36.42 36.345 43 33.96 29.325 44 19.491l-13.809-2.013L24 5Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-up\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m13 30 12-12 12 12\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-down\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M36 18 24 30 12 18\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-stopwatch-start\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24 44c9.389 0 17-7.611 17-17s-7.611-17-17-17S7 17.611 7 27s7.611 17 17 17Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M18 4h12m-6 15v8m8 0h-8m0-23v4\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-level\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M24 42 4 18.5 9.695 6h28.61L44 18.5 24 42Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m32 18-8 9-8-9\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-edit\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M7 42h36\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M11 26.72V34h7.317L39 13.308 31.695 6 11 26.72Z\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-comments-6ncdh3ka\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M33 38H22v-8h14v-8h8v16h-5l-3 3-3-3Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M4 6h32v24H17l-4 4-4-4H4V6Z\" data-follow-stroke=\"currentColor\"></path><path stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M12 22h6m-6-8h12\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-back\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"M44 40.836c-4.893-5.973-9.238-9.362-13.036-10.168-3.797-.805-7.412-.927-10.846-.365V41L4 23.545 20.118 7v10.167c6.349.05 11.746 2.328 16.192 6.833 4.445 4.505 7.009 10.117 7.69 16.836Z\" clip-rule=\"evenodd\" data-follow-stroke=\"currentColor\"></path></symbol><symbol id=\"nsk-close\" viewBox=\"0 0 48 48\" fill=\"none\"><path stroke-linejoin=\"round\" stroke-linecap=\"round\" stroke-width=\"4\" stroke=\"currentColor\" d=\"m8 8 32 32M8 40 40 8\" data-follow-stroke=\"currentColor\"></path></symbol></svg>";
  const EXTRA_CSS = `
/* ==== NS shell overrides ==== */
body.nsk-live #root { display: none !important; }
body.nsk-live .iconpark-icon { display: inline-block; }
body.nsk-live .site-title img, body.nsk-live .logo-link img { display: inline-block; vertical-align: middle; }
body.nsk-live .post-content img { display: inline; }
body.nsk-live #nsk-body-left .post-list .post-list-item > a { flex: 0 0 40px; width: 40px; }
body.nsk-live #nsk-body-left .post-list .post-list-item .post-list-content { flex: 1 1 0; min-width: 0; }
body.nsk-live .avatar-normal { object-fit: cover; background-color: var(--bg-sub-color); }
body.nsk-live .avatar { object-fit: cover; }
body.nsk-live { min-height: 100vh; }
.topic-carousel-item { display: none !important; }
.topic-carousel-item.is-active { display: flex !important; }
.topic-carousel-wrapper { position: relative; }
.topic-carousel-item .post-info { white-space: nowrap; }
.topic-carousel-item .post-list-content { white-space: nowrap; padding-right: 5px; }
.topic-carousel-panel { position: relative; overflow: hidden; min-height: 52px; }
.topic-carousel-item { border-bottom: 0 !important; padding-bottom: 0 !important; position: absolute !important; top: 0; left: 0; width: 100%; box-sizing: border-box; }
.carousel-mask { min-height: 52px; position: absolute; top: 0; right: 0; width: 20px; background: linear-gradient(to right, transparent, var(--bg-main-color) 50%, var(--bg-main-color)); }
.topic-carousel-index-wrapper { display: flex; padding: 0 0 8px; justify-content: center; align-items: center; border-bottom: 1px solid rgba(0, 0, 0, 0.05); }
.topic-carousel-index-item { width: 6px; height: 6px; border-radius: 50%; margin: 0 6px; display: block; background-color: rgba(0, 0, 0, 0.1); cursor: pointer; visibility: hidden; }
.topic-carousel-wrapper:hover .topic-carousel-index-item { visibility: visible; }
.current-carousel-index-item { background-color: rgba(0, 0, 0, 0.2); }
.dark-layout .topic-carousel-index-item { background-color: rgba(255, 255, 255, 0.1); }
.dark-layout .current-carousel-index-item { background-color: rgba(255, 255, 255, 0.2); }
.comment-menu { display: flex; justify-content: flex-end; align-items: center; }
.comment-menu .menu-item { color: #999; margin-right: 15px; cursor: pointer; }
.comment-menu .menu-item > svg, .comment-menu .menu-item > span { vertical-align: middle; }
.comment-menu .menu-item:hover { color: #333; }
.comment-menu .menu-item.clicked { color: #e70606; }
.comment-menu .menu-item .iconpark-icon { margin-right: 5px; }
.dark-layout .comment-menu .menu-item:hover { color: #ccc !important; }
.nsk-reply-form { margin-top: 16px; padding: 10px; }
.nsk-reply-form textarea { width: 100%; box-sizing: border-box; min-height: 96px; font-size: 13px; line-height: 1.5; }
.nsk-reply-form .nsk-reply-actions { margin-top: 8px; text-align: right; }
.nsk-empty { padding: 24px; text-align: center; color: #888; }
.nsk-error { padding: 20px; color: #b3261e; }
.global-mask { width: 100%; height: 150%; top: 0; left: 0; background-color: rgba(0, 0, 0, 0.15); position: fixed; z-index: 100; opacity: 0; transition: opacity 0.2s ease; }
.global-mask.is-open { opacity: 1; }
#left-slide-panel { background-color: #4a7a6e; width: 65%; min-width: 100px; height: 100%; height: 100dvh; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; order: 9999; top: 0; left: -100%; position: fixed; transition: all 0.5s; z-index: 101; }
html.nsk-drawer-open, body.nsk-drawer-open { overflow: hidden !important; overscroll-behavior: none; }
#left-slide-panel .user-card-container { padding: 12px 5px 5px; background-color: var(--bg-main-color); }
#left-slide-panel .welcome-new { border-radius: 1px; color: #888; padding: 6px 10px 14px; margin: 0 0 10px; box-shadow: 0 0 2px #999; }
#left-slide-panel .welcome-new h4 { margin: 0 0 6px; color: var(--text-color); }
.category-mobile { padding-top: 30px; }
.category-mobile h2, .category-mobile p { color: #eee; margin: 0 18px; padding: 5px 0; padding-left: 18px; font-size: 1rem; border-bottom: 1px dashed rgba(255, 255, 255, 0.15); }
.category-mobile h2 { padding-left: 9px; }
.category-mobile h2 * { vertical-align: middle; }
.category-mobile a.selected p { background-color: rgba(0, 0, 0, 0.2); }
.category-mobile .iconpark-icon { color: #eee; margin-right: 5px; width: 1rem; height: 1rem; }
.category-mobile p * { vertical-align: middle; }
@media (prefers-reduced-motion: reduce) { #left-slide-panel { transition: none !important; } }
@media screen and (max-width: 500px) {
  #search-site2.nsk-mobile-search { position: fixed; left: 0; right: 0; top: 0; z-index: 50; height: 36px; width: 100%; margin: 0; padding: 6px 34px 6px 10px; box-sizing: border-box; font-size: 14px; }
  .nsk-mobile-search-form { position: fixed; left: 0; right: 0; top: 0; z-index: 49; max-width: none; margin: 0; padding: 4px; background: var(--bg-main-color); }
}
/* auth pages (NodeSeek login / register structure) */
#login-panel legend { font-weight: 700; font-size: 1.4rem; }
#login-panel label { margin: 5px 0; }
#login-panel input { width: 100%; margin: 10px 0; }
#login-panel .login-btn-group { display: flex; align-items: center; justify-content: space-between; }
#register { background: #fff; padding: 30px; margin-top: 30px; box-shadow: 0 0 10px #0000001a; }
#register h1 { color: #2ea44f; margin-bottom: 15px; }
#register [for=password-reinput] { margin: 4px 0; display: inline-block; color: #555; }
#register > form { margin: 0 20px; }
#register > form > fieldset input[type=email], #register > form > fieldset input[type=text], #register > form > fieldset input[type=password] { width: 100%; }
#register > form > fieldset > legend { font-weight: 700; font-size: 1.1rem; margin-top: 10px; }
.dark-layout #register { background: var(--bg-main-color); }
.dark-layout #register [for=password-reinput] { color: #999; }
.nsk-form-error { color: #c51515; margin: 6px 0; font-size: 12px; }
.md-editor { margin: 30px 8px; border-radius: 5px; box-shadow: 0 0 3px #0000004d; background-color: var(--bg-sub-color); color: var(--text-color); overflow: hidden; }
.md-editor .tab-select { display: flex; align-items: center; padding: 0 1.5rem; color: #777; background-color: #f8f8f8; font-size: 14px; line-height: 30px; height: 30px; }
.dark-layout .md-editor .tab-select { background-color: var(--bg-sub-color); color: #aaa; }
.md-editor .mde-toolbar { height: 28px; border-top: 1px solid rgba(0, 0, 0, 0.1); padding: 0 10px; }
.md-editor .content-area { min-height: 250px; border-top: 1px solid rgba(0, 0, 0, 0.1); border-bottom: 1px solid rgba(0, 0, 0, 0.1); }
.md-editor .content-area #markdown-input { border: none; width: 100%; height: 250px; box-sizing: border-box; resize: none; line-height: 1.5; padding: 0.5rem; font-size: 14px; background: transparent; color: inherit; }
.md-editor .content-area #markdown-input:hover { outline: #b4cdb9 1px solid; }
.md-editor .topic-select { display: flex; justify-content: space-between; align-items: center; padding: 0 1.5rem; font-size: 14px; line-height: 30px; height: 30px; }
.md-editor .topic-select .submit { padding: 0 1rem; font-size: 14px; line-height: 25px; height: 25px; border-radius: 4px; }
.comment-menu .menu-item[data-nsk-menu-unsupported] { cursor: default; opacity: 0.65; }
.head-container {
  box-shadow: rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.06) 0px 2px 4px -1px;
  height: 150px;
  padding: 0 20px;
  margin-top: 20px;
  margin-bottom: 20px;
  border-radius: 9px;
  display: flex;
  align-items: center;
  background-color: var(--glass-color);
  backdrop-filter: blur(2px);
}
@media screen and (max-width: 500px) {
.head-container {
    margin: 20px 4px;
    box-shadow: rgba(60, 64, 67, 0.3) 0px 1px 2px 0px, rgba(60, 64, 67, 0.15) 0px 1px 3px 1px;
}
}
.head-container .avatar {
  border-radius: 9px;
  max-width: 100px;
  box-shadow: 0 0 4px rgba(0, 0, 0, 0.01);
}
.head-container .word {
  padding-left: 14px;
  font-size: 18px;
  line-height: 1.2;
  color: var(--text-color);
  flex: 1;
}
.head-container .username {
  font-size: 28px;
}
.selector {
  box-shadow: rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.06) 0px 2px 4px -1px;
  padding: 20px;
  background-color: var(--glass-color);
  backdrop-filter: blur(2px);
  border-radius: 9px;
  color: #444;
  margin-bottom: 10px;
}
@media screen and (max-width: 500px) {
.selector {
    margin: 20px 4px;
    box-shadow: rgba(60, 64, 67, 0.3) 0px 1px 2px 0px, rgba(60, 64, 67, 0.15) 0px 1px 3px 1px;
}
}
.selector .select-item {
  display: inline-block;
  padding: 10px 0;
  margin-right: 30px;
  font-size: 1.1rem;
  cursor: pointer;
  border-bottom: 1px solid transparent;
}
.selector .select-item:hover {
  border-bottom: 1px solid #9191ff;
}
.selector .router-link-active {
  border-bottom: 1px solid #0000ff;
}
.selector .hr {
  border-top: 1px solid #080845;
}
.card-block {
  display: flex;
  justify-content: space-between;
}
.card-item {
  flex: 1;
  margin: 20px 10px;
  height: 150px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 0 5px;
  background-color: rgba(0, 0, 0, 0.808);
  color: white;
  border-radius: 10%;
  text-align: center;
}
@media screen and (max-width: 500px) {
.card-item {
    font-size: 12px;
    height: 75px;
    margin: 20px 3px;
}
}
.card-item .name,
.card-item .value {
  font-weight: bold;
  font-size: 1rem;
  margin-bottom: 5px;
}
@media screen and (max-width: 500px) {
.card-item .name,
  .card-item .value {
    font-size: 12px;
    margin-bottom: 2px;
}
}
.card-item .value {
  font-weight: normal;
}
.card-item .iconpark-icon {
  width: 30px;
  height: 30px;
  margin-bottom: 5px;
}
@media screen and (max-width: 500px) {
.card-item .iconpark-icon {
    width: 20px;
    height: 20px;
    margin-bottom: 2px;
}
}
.readme {
  background-color: var(--bg-main-color);
  padding: 1rem;
}
.discussion-wrapper {
  background-color: rgba(0, 0, 0, 0.808);
  margin: 20px;
  border-radius: 3px;
}
@media screen and (max-width: 500px) {
.discussion-wrapper {
    margin: 20px 5px;
}
}
.discussion-wrapper p {
  padding: 0 20px;
  color: #999;
}
.discussion-wrapper p:hover {
  color: #aaa;
}
.discussion-wrapper a {
  color: white;
}
.discussion-wrapper a:hover {
  color: #ccc;
}
.discussion-wrapper .discussion-item {
  padding: 4px 10px;
  font-size: 14px;
  display: flex;
  align-items: center;
}
.discussion-wrapper .discussion-item > :nth-last-child(2) {
  flex: 1;
  margin-right: auto;
}
.discussion-wrapper .discussion-item .iconpark-icon {
  width: 14px;
  height: 14px;
  color: white;
}
.discussion-wrapper .discussion-item .iconpark-icon:hover {
  transform: scale(1.5);
}
.discussion-wrapper .discussion-item:nth-child(n+2) {
  border-top: 1px dashed #464646;
}
.head-container .role-tag {
  font-size: 15px;
  font-weight: normal;
  vertical-align: 6px;
  padding: 3px 6px;
}


/* 亮色模式变量 (默认) */
.search-overlay {
  --bg-overlay: rgba(0, 0, 0, 0.1);
  --bg-card: #ffffff;
  --bg-muted: #f4f4f5;
  --border-color: #e4e4e7;
  --text-main: #09090b;
  --text-muted: #71717a;
  --accent: #137930;
  --accent-text: #ffffff;
  --ring-color: rgba(24, 24, 27, 0.1);
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 15vh;
  background: var(--bg-overlay);
  backdrop-filter: none;
  /* 去掉模糊 */
  outline: none;
}
/* 暗色模式变量覆盖 */
body.dark-layout .search-overlay {
  --bg-overlay: rgba(0, 0, 0, 0.2);
  --bg-card: #272727;
  --bg-muted: #2d2d2d;
  --border-color: #1d1d1dbf;
  --text-main: #fafafa;
  --text-muted: #a1a1aa;
  --accent: #259946;
  --accent-text: #09090b;
  --ring-color: rgba(250, 250, 250, 0.2);
}
/* 卡片容器 */
.glass-card {
  width: 90%;
  max-width: 600px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
  overflow: hidden;
  position: relative;
}
/* 顶部导航 */
.glass-tabs {
  display: flex;
  align-items: center;
  padding: 0 12px;
  background: transparent;
  border-bottom: 1px solid var(--border-color);
}
.tab-btn {
  border: none;
  background: transparent;
  padding: 16px 16px;
  color: var(--text-muted);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  position: relative;
  transition: color 0.2s;
}
.tab-btn:hover {
  color: var(--text-main);
}
.tab-btn.active {
  color: var(--text-main);
}
.tab-btn.active::after {
  content: "";
  position: absolute;
  bottom: -1px;
  left: 0;
  right: 0;
  height: 2px;
  background: var(--accent);
}
.tab-icon {
  width: 16px;
  height: 16px;
}
.glass-close {
  margin-left: auto;
  background: transparent;
  border: none;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}
.glass-close:hover {
  background: var(--bg-muted);
  color: var(--text-main);
}
.glass-close svg {
  width: 20px;
  /* 必须有明确单位 */
  height: 20px;
  flex-shrink: 0;
  /* 防止在 flex 容器中被挤压 */
  display: block;
  /* 消除 baseline 间隙 */
}
/* 内容区 */
.glass-content {
  padding: 20px;
}
/* 版块小胶囊 (Pills) */
.sub-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 16px;
}
.sub-pill {
  padding: 4px 12px;
  background: var(--bg-muted);
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: 0.2s;
}
.sub-pill:not(.active):hover {
  background: var(--border-color);
  color: var(--text-main);
}
body.dark-layout .sub-pill:not(.active):hover {
  background: #666;
}
.sub-pill.active {
  background: var(--accent);
  color: var(--accent-text);
}
/* 输入框组合 */
.glass-input-group {
  display: flex;
  gap: 8px;
  align-items: center;
}
.glass-input-group input {
  flex: 1;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 0 16px;
  height: 44px;
  color: var(--text-main);
  font-size: 15px;
  transition: all 0.2s;
  min-width: 0;
}
.glass-input-group input:focus {
  outline: none;
  border-color: var(--text-muted);
  box-shadow: 0 0 0 2px var(--ring-color);
}
.glass-input-group input::-moz-placeholder {
  color: var(--text-muted);
  opacity: 0.5;
}
.glass-input-group input::placeholder {
  color: var(--text-muted);
  opacity: 0.5;
}
/* 搜索按钮 */
.glass-search-btn {
  background: var(--accent);
  color: var(--accent-text);
  border: none;
  padding: 0 16px;
  height: 44px;
  border-radius: 8px;
  font-weight: 500;
  font-size: 14px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  transition: opacity 0.2s;
}
.glass-search-btn:hover {
  opacity: 0.9;
}
.glass-search-btn svg {
  width: 16px;
  height: 16px;
}
/* 极简流光动画 */
.dynamic-glow {
  position: absolute;
  top: 10%;
  left: 50%;
  transform: translateX(-50%);
  width: 300px;
  height: 200px;
  background: radial-gradient(circle, var(--ring-color) 0%, transparent 70%);
  z-index: -1;
  pointer-events: none;
}
/* 动画效果：更轻微、更快速 */
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.15s ease;
}
.modal-fade-enter,
.modal-fade-leave-to {
  opacity: 0;
}
@media (max-width: 640px) {
.search-overlay {
    padding-top: 0;
    background: var(--bg-card);
}
.glass-card {
    width: 100%;
    height: 100%;
    border-radius: 0;
    border: none;
    box-shadow: none;
}
.glass-tabs {
    padding-top: env(safe-area-inset-top);
}
.glass-search-btn span {
    display: none;
}
}
/* 保持原有样式并增加以下新样式 */
.glass-search-btn {
  /* 确保按钮里的文字不换行 */
  white-space: nowrap;
  flex-shrink: 0;
}
.search-history {
  margin-top: 20px;
  border-top: 1px solid var(--border-color);
  padding-top: 15px;
}
.history-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.history-header span {
  font-size: 13px;
  color: var(--text-muted);
  font-weight: 600;
}
.clear-history-btn {
  background: transparent;
  border: none;
  font-size: 12px;
  color: var(--text-muted);
  cursor: pointer;
}
.clear-history-btn:hover {
  color: var(--accent);
}
.history-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.history-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  background: var(--bg-muted);
  border-radius: 20px;
  cursor: pointer;
  transition: all 0.2s;
  border: 1px solid transparent;
}
.history-item:hover {
  background: var(--bg-card);
  border-color: var(--accent);
}
.history-keyword {
  font-size: 13px;
  color: var(--text-main);
}
.history-scope-tag {
  font-size: 10px;
  color: var(--accent);
  background: var(--ring-color);
  padding: 1px 6px;
  border-radius: 4px;
  opacity: 0.8;
}
/* 原有样式保持不变... */


html.nsk-search-open, body.nsk-search-open { overflow: hidden !important; }

/* detail post rendering */
body.nsk-live .post-content p, body.nsk-live .post-content li, body.nsk-live .post-content a, body.nsk-live .post-content td, body.nsk-live .post-content th { overflow-wrap: anywhere; word-break: break-word; }
body.nsk-live .post-content pre, body.nsk-live .post-content pre * { overflow-wrap: normal; word-break: normal; }
body.nsk-live .post-content .tide-media { display: block; margin: 1.35em 0; }
body.nsk-live .post-content .tide-media iframe,
body.nsk-live .post-content .tide-media video { display: block; width: 100%; aspect-ratio: 16 / 9; max-height: 72vh; border: 0; border-radius: 8px; background: #000; object-fit: contain; box-shadow: 0 18px 46px -28px rgba(0, 0, 0, 0.55); }
body.nsk-live .post-content .tide-media-audio { display: flex; flex-direction: column; gap: 0.55rem; padding: 0.85rem 1rem; border: 1px solid rgba(0, 0, 0, 0.1); border-radius: 8px; background: var(--bg-sub-color); }
body.nsk-live .post-content .tide-media audio { display: block; width: 100%; height: 42px; accent-color: #2ea44f; }
body.nsk-live .post-content .tide-media-music audio { margin: 8px 0; }
body.nsk-live .post-content .tide-toc summary { cursor: pointer; }
body.nsk-live .post-content .tide-toc summary::-webkit-details-marker { display: none; }
body.nsk-live .post-content .tide-toc summary::before { content: "▸"; display: inline-block; margin-right: 0.45rem; transition: transform 0.15s ease; }
body.nsk-live .post-content .tide-toc[open] summary::before { transform: rotate(90deg); }
body.nsk-live .post-content .tide-toc ul { margin: 0; padding: 0 1rem 0.85rem 1.9rem; }
body.nsk-live .post-content .tide-toc li { margin: 0.2rem 0; }
body.nsk-live .post-content .tide-toc .tide-toc-3 { padding-left: 1rem; font-size: 0.85rem; }

/* detail widgets */
.nsk-modal-mask { position: fixed; inset: 0; z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 20px; background: rgba(0, 0, 0, 0.25); }
.nsk-modal { width: min(520px, 100%); max-height: 80vh; overflow: auto; box-sizing: border-box; padding: 16px 20px; border-radius: 8px; background: var(--bg-main-color); color: var(--text-color); box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.15); }
.nsk-modal h3 { display: flex; align-items: center; justify-content: space-between; margin: 0 0 10px; font-size: 16px; }
.nsk-modal .nsk-modal-close { cursor: pointer; color: #888; }
.nsk-modal .nsk-modal-row { display: flex; gap: 10px; padding: 4px 0; border-bottom: 1px dashed rgba(0, 0, 0, 0.08); font-size: 13px; line-height: 1.5; }
.nsk-modal .nsk-modal-row b { flex: 0 0 84px; color: #888; font-weight: 400; }
.nsk-modal .nsk-modal-row span { min-width: 0; flex: 1; overflow-wrap: anywhere; }

@media screen and (max-width: 500px) {
  body.nsk-live .mobile-nav { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  body.nsk-live .mobile-nav::-webkit-scrollbar { display: none; }
  body.nsk-live .mobile-nav li { flex: 0 0 auto; }
}

body.nsk-live .code-copy-btn { color: #666; background: rgba(0, 0, 0, 0.06); }
body.nsk-live .code-copy-btn:hover { background: rgba(0, 0, 0, 0.18); color: #fff; }
body.nsk-live .dark-layout .code-copy-btn { color: #ddd; background: rgba(255, 255, 255, 0.1); }
body.nsk-live .dark-layout .code-copy-btn:hover { background: rgba(255, 255, 255, 0.2); }
body.nsk-live .code-copy-btn.copied { background: #2ecc71; color: #fff; }
body.dark-layout .nsk-modal .nsk-modal-row { border-bottom-color: rgba(255, 255, 255, 0.1); }
body.dark-layout .nsk-modal .nsk-modal-row b { color: #999; }

`;
  const ref = window.TideTheme && window.TideTheme.__ns || {};
  let seq = 0;
  let styleEl = null;
  let nodes = [];
  let carouselTimer = null;
  let resizeTimer = null;
  let lastMobile = null;
  let disposers = [];
  let drawerOpen = false;
  let drawerLockY = 0;
  let lastCategories = [];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(v) {
    return String(v === null || v === undefined ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function icon(name, extra = "") {
    return `<svg class="iconpark-icon"${extra ? ' style="' + extra + '"' : ""}><use href="#nsk-${name}"></use></svg>`;
  }
  function api(path) {
    return fetch("/api" + path, { headers: { Accept: "application/json" }, credentials: "same-origin" }).then(async (res) => {
      let body = null;
      try { body = await res.json(); } catch (e) { body = null; }
      if (!res.ok || !body || body.ok === false) throw new Error((body && body.error) || "请求失败");
      return body.data;
    });
  }
  const apiCache = new Map();
  function cachedApi(path, ttl) {
    const now = Date.now();
    const hit = apiCache.get(path);
    if (hit && hit.expires > now) return hit.promise;
    const promise = api(path);
    apiCache.set(path, { expires: now + (ttl || 30000), promise });
    promise.catch(() => apiCache.delete(path));
    return promise;
  }
  function isDark() { return document.documentElement.classList.contains("dark"); }
  function themeParam() { return new URLSearchParams(location.search).get("theme"); }
  function go(path) {
    const theme = themeParam();
    if (theme) {
      const url = new URL(path, location.origin);
      if (!url.searchParams.has("theme")) url.searchParams.set("theme", theme);
      path = url.pathname + url.search + url.hash;
    }
    location.href = path;
  }
  const DATE_FMT = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  function parseDate(value) {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
    let s = String(value).trim();
    if (!s) return null;
    if (!/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s)) {
      s = s.replace(" ", "T");
      if (!s.includes("T")) s += "T00:00:00";
      s += "+08:00";
    }
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  function dateTitle(value) {
    const d = parseDate(value);
    return d ? DATE_FMT.format(d).replace(",", "") : "";
  }
  function dateAttr(value) {
    const d = parseDate(value);
    return d ? d.toISOString() : "";
  }
  function timeAgo(value) {
    const d = parseDate(value);
    if (!d) return "";
    const t = d.getTime();
    const sec = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (sec < 60) return sec + "s ago";
    const min = Math.floor(sec / 60);
    if (min < 60) return min + "min ago";
    const hour = Math.floor(min / 60);
    if (hour < 24) return hour + "h " + (min % 60) + "min ago";
    const day = Math.floor(hour / 24);
    return day + "days ago";
  }
  function displayName(u) {
    if (!u) return "匿名";
    if (u.nickname) return String(u.nickname);
    if (u.username) return String(u.username);
    if (u.status === "disabled") return "已注销";
    return "用户" + (u.id || "");
  }
  function avatarFallback(u) {
    const id = Number(u && u.id) || 0;
    return "/avatars/tide/" + ((((id - 1) % 57) + 57) % 57) + ".png";
  }
  function avatarOf(u) {
    if (u && u.avatar) return u.avatar;
    return avatarFallback(u);
  }
  function avatarImg(u, cls) {
    const id = Number(u && u.id) || 0;
    const fallback = avatarFallback(u);
    return `<img src="${esc(avatarOf(u))}" alt="${esc(displayName(u))}" data-uid="${id}" class="${cls || "avatar-normal"}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${fallback}'">`;
  }
  function categoryIcon(slug) {
    const map = {
      announce: "announcement",
      general: "tea",
      tech: "formula",
      updates: "receiver",
      tutorials: "school",
      "wallpaper-phone": "pic-one",
      "wallpaper-desktop": "dashboard-one",
      theme: "optimize",
    };
    return map[slug] || "all-application-73gj9dff";
  }
  function listBase(route) {
    return route.category ? "/c/" + encodeURIComponent(route.category) : "/";
  }
  function listUrl(route, patch) {
    const next = Object.assign({}, route, patch || {});
    const sp = new URLSearchParams();
    if (next.q) sp.set("q", next.q);
    if (next.tag) sp.set("tag", next.tag);
    if (next.sort === "new") sp.set("sort", "new");
    if (next.page && Number(next.page) > 1) sp.set("page", String(next.page));
    const qs = sp.toString();
    return listBase(next) + (qs ? "?" + qs : "");
  }
  function parseRoute() {
    const path = location.pathname;
    const sp = new URLSearchParams(location.search);
    const sort = sp.get("sort") === "new" ? "new" : "latest";
    const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
    if (path === "/" || path === "/index.html") {
      return { type: "list", category: sp.get("category") || "", q: sp.get("q") || "", tag: sp.get("tag") || "", sort, page };
    }
    if (path === "/login") return { type: "login" };
    if (path === "/register") return { type: "register" };
    let m = path.match(/^\/c\/([^/]+)\/?$/);
    if (m) {
      return { type: "list", category: decodeURIComponent(m[1]), q: sp.get("q") || "", tag: sp.get("tag") || "", sort, page };
    }
    m = path.match(/^\/t\/(\d+)\/?$/);
    if (m) return { type: "topic", id: Number(m[1]), page: page };
    m = path.match(/^\/u\/(\d+)\/?$/);
    if (m) return { type: "profile", id: Number(m[1]) };
    return null;
  }
  function ensureStyle() {
    if (styleEl && styleEl.isConnected) return;
    styleEl = document.getElementById("nsk-live-style");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "nsk-live-style";
      styleEl.textContent = NS_PURE + "\n" + NS_CSS + "\n" + EXTRA_CSS;
      document.head.appendChild(styleEl);
    }
  }
  function teardownStyles() {
    if (styleEl) { styleEl.remove(); styleEl = null; }
    document.body.classList.remove("nsk-live", "bg1", "bg2", "light-layout", "dark-layout", "nsk-left-open", "nsk-drawer-open", "nsk-search-open");
    document.documentElement.classList.remove("nsk-drawer-open");
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.width = "";
  }
  function openDrawer() {
    const panel = document.getElementById("left-slide-panel");
    if (!panel) return;
    const mask = document.querySelector(".global-mask");
    const toggle = document.getElementById("toggle-left-panel");
    const toggleBtn = toggle && (toggle.querySelector("a") || toggle);
    if (!drawerOpen) {
      drawerLockY = window.scrollY;
      drawerOpen = true;
      document.documentElement.classList.add("nsk-drawer-open");
      document.body.classList.add("nsk-drawer-open");
      document.body.style.position = "fixed";
      document.body.style.top = "-" + drawerLockY + "px";
      document.body.style.width = "100%";
    }
    panel.removeAttribute("inert");
    panel.setAttribute("aria-hidden", "false");
    panel.style.left = "0px";
    if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "true");
    if (mask) {
      mask.style.display = "block";
      requestAnimationFrame(() => mask.classList.add("is-open"));
    }
  }
  function closeDrawer(restoreFocus) {
    const panel = document.getElementById("left-slide-panel");
    const mask = document.querySelector(".global-mask");
    const toggle = document.getElementById("toggle-left-panel");
    const toggleBtn = toggle && (toggle.querySelector("a") || toggle);
    if (panel) {
      panel.style.left = "-100%";
      panel.setAttribute("inert", "");
      panel.setAttribute("aria-hidden", "true");
    }
    if (mask) {
      mask.classList.remove("is-open");
      setTimeout(() => { if (!drawerOpen && mask) mask.style.display = "none"; }, 220);
    }
    if (drawerOpen) {
      drawerOpen = false;
      document.documentElement.classList.remove("nsk-drawer-open");
      document.body.classList.remove("nsk-drawer-open");
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.width = "";
      window.scrollTo(0, drawerLockY);
    }
    if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "false");
    if (restoreFocus && toggleBtn) toggleBtn.focus({ preventScroll: true });
  }
  function cleanupNodes() {
    if (drawerOpen) closeDrawer(false);
    document.body.classList.remove("nsk-search-open");
    if (carouselTimer) { clearInterval(carouselTimer); carouselTimer = null; }
    for (const fn of disposers) { try { fn(); } catch (e) {} }
    disposers = [];
    for (const n of nodes) { try { n.remove(); } catch (e) {} }
    nodes = [];
  }
  function teardown() {
    seq++;
    cleanupNodes();
    teardownStyles();
    document.documentElement.classList.add("nsk-fallback");
  }
  function syncBodyTheme() {
    const dark = isDark();
    document.body.classList.toggle("dark-layout", dark);
    document.body.classList.toggle("light-layout", !dark);
  }
  function toggleTheme() {
    const dark = !isDark();
    document.documentElement.classList.toggle("dark", dark);
    try { localStorage.setItem("tide-theme", dark ? "dark" : "light"); } catch (e) {}
    syncBodyTheme();
    $$(".color-theme-switcher use").forEach((u) => u.setAttribute("href", dark ? "#nsk-moon" : "#nsk-sun-one"));
  }
  function isMobile() { return window.matchMedia("(max-width: 500px)").matches; }
  function currentQ(route) { return route.type === "list" ? (route.q || "") : ""; }
  function headerHtml(site, categories, route, mobile) {
    const name = esc(site.name || "潮汐 Tide");
    const logo = site.theme && site.theme.logo ? site.theme.logo : "/apple-touch-icon.png";
    const themeIcon = icon(isDark() ? "moon" : "sun-one");
    const q = esc(currentQ(route));
    const nav = categories.map((c) => `<li><a href="/c/${encodeURIComponent(c.slug)}">${esc(c.name)}</a></li>`).join("");
    const searchForm = (hidden) => `<form method="get" action="/" class="search-box pure-form" role="search"${hidden ? ' style="display:none"' : ""}>
      <input type="text" id="search-site2" name="q" value="${q}" placeholder="Search" accesskey="/" aria-label="Enter your search term" title="输入搜索内容" role="searchbox" style="height:30px" autocomplete="off">
      <svg class="iconpark-icon search-icon" style="width:17px;height:17px;color:#666"><use href="#nsk-search"></use></svg>
      <input type="submit" value="" style="display:none">
    </form>`;
    const themeSwitcher = `<div class="color-theme-switcher" role="button" tabindex="0" aria-label="切换明暗主题">${themeIcon}</div>`;
    if (mobile) {
      return `<header data-nsk>
        <div id="nsk-head" class="nsk-container">
          <ul class="nav-menu">
            <li id="toggle-left-panel" class="meta-button"><a href="javascript:void(0)" aria-label="打开版块菜单" aria-controls="left-slide-panel" aria-expanded="false"><svg class="iconpark-icon"><use href="#nsk-hamburger-button-6d5mjlk8"></use></svg></a></li>
            <li style="margin-right: auto;"><a href="/" class="logo-link"><img src="${esc(logo)}" alt="logo" style="max-height:28px;vertical-align:middle;margin-right:2px"> <span style="vertical-align:middle;">${name}</span></a></li>
            <li id="mobile-search" class="right-button-group"><a href="javascript:void(0)" aria-label="搜索">${icon("search")}</a></li>
            <li class="right-button-group color-theme-switcher" role="button" tabindex="0" aria-label="切换明暗主题">${themeIcon}</li>
          </ul>
          ${searchForm(true)}
        </div>
        <ul class="mobile-nav">
          <li class="${route.type === "list" && !route.category ? "current-category" : ""}"><a href="/">全部</a></li>
          ${categories.map((c) => `<li class="${route.type === "list" && route.category === c.slug ? "current-category" : ""}"><a href="/c/${encodeURIComponent(c.slug)}">${esc(c.name)}</a></li>`).join("")}
        </ul>
      </header>`;
    }
    return `<header data-nsk>
      <div id="nsk-head" class="nsk-container">
        <strong class="site-title"><a href="/"><img src="${esc(logo)}" alt="logo" style="max-height:36px;vertical-align:middle"> <span class="title-text" style="vertical-align:middle;">${name}</span><span class="beta-icon">beta</span></a></strong>
        <ul class="nav-menu">${nav}</ul>
        ${searchForm(false)}
        ${themeSwitcher}
      </div>
    </header>`;
  }
  function leftPanelHtml(categories, route) {
    const active = route.type === "list" ? route.category : "";
    const rows = categories.map((c) => `<li class="${active === c.slug ? "current-category" : ""}"><a href="/c/${encodeURIComponent(c.slug)}">${icon(categoryIcon(c.slug))} <span>${esc(c.name)}</span></a></li>`).join("");
    return `<div id="nsk-left-panel-container" data-nsk>
      <div class="nsk-panel category-list">
        <h4 aria-level="2">${icon("all-application-73gj9dff")} <span>所有版块</span></h4>
        <ul>${rows}</ul>
      </div>
    </div>`;
  }
  function drawerHtml(site, me, categories, route) {
    const active = route.type === "list" ? route.category : "";
    const rows = categories.map((c) => `<a href="/c/${encodeURIComponent(c.slug)}" class="${active === c.slug ? "selected" : ""}"><p>${icon(categoryIcon(c.slug))} <span>${esc(c.name)}</span></p></a>`).join("");
    const account = me
      ? `<div class="user-card-container welcome-new"><h4>你好，${esc(displayName(me))}!</h4><p style="line-height:1.5">欢迎回到 ${esc(site.name || "潮汐 Tide")}。</p><div class="P"><a href="/u/${me.id}" class="btn" style="color:white;margin-right:5px;">个人主页</a> <a href="/settings" class="btn" style="color:white;margin-right:5px;">设置</a> <a href="/login" class="btn" data-nsk-logout style="color:white">退出</a></div></div>`
      : `<div class="user-card-container welcome-new"><h4>你好啊，陌生人!</h4><p style="line-height:1.5">我的朋友，看起来你是新来的，如果想参与到讨论中，点击下面的按钮！</p><p></p><div class="P"><a href="/login" rel="nofollow" class="btn" style="color:white;margin-right:5px;">登录</a> <a href="/register" rel="nofollow" class="btn" style="color:white">注册</a></div></div>`;
    return `<div class="nsk-drawer-root" data-nsk><div class="global-mask" style="display:none"></div><div id="left-slide-panel" style="left:-100%" role="dialog" aria-modal="true" aria-label="版块菜单" aria-hidden="true" inert>${account}<div class="category-mobile"><h2>${icon("all-application-73gj9dff")} <span>所有板块</span></h2><div>${rows}</div></div></div></div>`;
  }
  function openWhois(domain) {
    let mask = document.getElementById("nsk-whois-mask");
    if (!mask) {
      mask = document.createElement("div");
      mask.id = "nsk-whois-mask";
      mask.className = "nsk-modal-mask";
      mask.setAttribute("data-nsk", "");
      document.body.appendChild(mask);
      mask.addEventListener("click", (e) => { if (e.target === mask) mask.remove(); });
    }
    mask.innerHTML = `<div class="nsk-modal"><h3><span>WHOIS ${esc(domain)}</span><span class="nsk-modal-close">×</span></h3><div class="nsk-modal-row"><span>正在查询注册信息…</span></div></div>`;
    mask.querySelector(".nsk-modal-close").addEventListener("click", () => mask.remove());
    api("/tools/whois?domain=" + encodeURIComponent(domain)).then((data) => {
      const d = data || {};
      const row = (label, value) => `<div class="nsk-modal-row"><b>${label}</b><span>${esc(value || "—")}</span></div>`;
      const statuses = Array.isArray(d.statuses) && d.statuses.length ? d.statuses.join(" / ") : "";
      const ns = Array.isArray(d.nameservers) && d.nameservers.length ? d.nameservers.join(" / ") : "";
      mask.querySelector(".nsk-modal").innerHTML = `<h3><span>WHOIS ${esc(d.domain || domain)}</span><span class="nsk-modal-close">×</span></h3>
        ${row("注册商", d.registrar)}${row("注册人", d.registrant || "未公开")}
        ${row("注册时间", d.registered ? dateTitle(d.registered) : "")}${row("更新时间", d.updated ? dateTitle(d.updated) : "")}${row("到期时间", d.expires ? dateTitle(d.expires) : "")}
        ${row("域名状态", statuses)}${row("DNS 服务器", ns)}
        <div class="nsk-modal-row"><span style="color:#888;font-size:12px">数据来自公开 RDAP 查询，仅供参考。</span></div>`;
      mask.querySelector(".nsk-modal-close").addEventListener("click", () => mask.remove());
    }).catch((e) => {
      const el = mask.querySelector(".nsk-modal");
      if (el) el.innerHTML = `<h3><span>WHOIS ${esc(domain)}</span><span class="nsk-modal-close">×</span></h3><div class="nsk-modal-row"><span>${esc(e.message || "查询失败")}</span></div>`;
      const close = mask.querySelector(".nsk-modal-close");
      if (close) close.addEventListener("click", () => mask.remove());
    });
  }
  function searchOverlayHtml(categories) {
    const pills = (categories || []).map((c) => `<button type="button" class="sub-pill" data-search-cat="${esc(c.slug)}">${esc(c.name)}</button>`).join("");
    return `<div class="search-overlay" style="display:none" role="dialog" aria-modal="true" aria-label="搜索">
      <div class="glass-card">
        <div class="glass-tabs">
          <button type="button" class="tab-btn active">${icon("search")} <span>帖子</span></button>
          <button type="button" class="glass-close" aria-label="关闭搜索">${icon("close")}</button>
        </div>
        <div class="glass-content">
          <div class="sub-nav"><button type="button" class="sub-pill active" data-search-cat="">全部</button>${pills}</div>
          <div class="glass-input-group"><input type="text" id="nsk-search-input" placeholder="搜索帖子..." autocomplete="off"><button type="button" class="glass-search-btn">${icon("search")}<span>搜索</span></button></div>
          <div class="search-history" style="display:none"><div class="history-header"><span>搜索历史</span><button type="button" class="clear-history-btn">清除</button></div><div class="history-list"></div></div>
        </div>
      </div>
    </div>`;
  }
  function ensureSearchOverlay(categories) {
    let overlay = document.querySelector(".search-overlay");
    if (overlay) return overlay;
    const holder = document.createElement("div");
    holder.innerHTML = searchOverlayHtml(categories);
    overlay = holder.firstElementChild;
    if (!overlay) return null;
    overlay.setAttribute("data-nsk", "");
    document.body.appendChild(overlay);
    nodes.push(overlay);
    return overlay;
  }
  function uniqueUsers(list) {
    const map = new Map();
    for (const u of list || []) {
      if (u && u.id && !map.has(u.id)) map.set(u.id, u);
    }
    return Array.from(map.values());
  }
  function rightPanelHtml(site, me, categories, newUsers) {
    const quick = [
      ["/apps", "diamonds", "应用中心"],
      ["/p/tide_docs", "balance-two", "文档中心"],
      ["/p/tide_daily-wallpaper", "optimize", "每日壁纸"],
      ["/tags", "key", "标签"],
      ["/more", "cooperative-handshake", "更多入口"],
      ["/bookmarks", "link", "我的收藏"],
    ];
    const quickItems = quick.map(([href, ic, label]) => `<li><a href="${href}">${icon(ic)} <span>${label}</span></a></li>`).join("");
    const welcome = me
      ? `<div class="nsk-panel"><h4>你好，${esc(displayName(me))}!</h4><div class="small-margin">欢迎回到 ${esc(site.name || "潮汐 Tide")}。</div><div class="small-margin"><a href="/u/${me.id}" class="btn" style="color:white;margin-right:5px;">个人主页</a> <a href="/settings" class="btn" style="color:white;margin-right:5px;">设置</a> <a href="/login" class="btn" data-nsk-logout style="color:white">退出</a></div></div>`
      : `<div class="nsk-panel"><h4>你好啊，陌生人!</h4><div class="small-margin">我的朋友，看起来你是新来的，如果想参与到讨论中，点击下面的按钮！</div><div class="small-margin"><a href="/login" rel="nofollow" class="btn" style="color:white;margin-right:5px;">登录</a> <a href="/register" rel="nofollow" class="btn" style="color:white">注册</a></div></div>`;
    const categoryList = `<div class="nsk-panel category-list"><h4 aria-level="2">${icon("all-application-73gj9dff")} <span>所有版块</span></h4><ul>${(categories || []).map((c) => `<li><a href="/c/${encodeURIComponent(c.slug)}">${icon(categoryIcon(c.slug))} <span>${esc(c.name)}</span></a></li>`).join("")}</ul></div>`;
    const users = site.stats && site.stats.users ? site.stats.users : 0;
    const newcomers = (newUsers || []).length
      ? `<h4 aria-level="2">🎉欢迎新用户🎉</h4><div class="nsk-new-member-board">${newUsers.slice(0, 8).map((u) => `<div class="new-member-item"><a href="/u/${u.id}" title="${esc(displayName(u))}">${avatarImg(u)}</a><div>${esc(displayName(u))}</div></div>`).join("")}</div>`
      : "";
    return `${welcome}
      <div class="nsk-panel quick-access"><h4 aria-level="2">${icon("rocket-one")} <span>快捷功能区</span></h4><ul role="nav">${quickItems}</ul></div>
      ${categoryList}
      <div class="nsk-panel"><h4 aria-level="2">📈用户数目📈</h4><div style="padding: 5px 20px;">目前论坛共有${users}位seeker</div>${newcomers}</div>`;
  }
  function fastNavHtml() {
    return `<div id="fast-nav-button-group" data-nsk><div id="back-to-top" class="nav-item-btn" role="button" title="回到顶部">${icon("up")}</div><div id="back-to-parent" class="nav-item-btn" role="button" title="返回上一级">${icon("back")}</div><div id="back-to-bottom" class="nav-item-btn" role="button" title="回到底部">${icon("down")}</div></div>`;
  }
  function footerHtml() {
    const icon = (name) => `<svg class="iconpark-icon" style="width:32px;height:32px;color:#999"><use href="#nsk-${name}"></use></svg>`;
    return `<footer data-nsk><div class="contain">
      <div class="col pc"><div class="group-head-link">相关网站</div><ul><a href="https://gitea.com/xkd/bbs" target="_blank" rel="noopener external nofollow"><li>Gitea 仓库</li></a><a href="/p/tide_docs" target="_blank"><li>文档中心</li></a><a href="/apps" target="_blank"><li>应用中心</li></a></ul></div>
      <div class="col pc"><div class="group-head-link">站内导航</div><ul><a href="/about"><li>关于本站</li></a><a href="/c/theme"><li>主题版块</li></a><a href="/tags"><li>标签</li></a><a href="/feed.xml"><li>RSS订阅</li></a><a href="/sitemap.xml"><li>sitemap</li></a></ul></div>
      <div class="col"><div class="group-head-link">主题与文档</div><ul><a href="/apps"><li>应用中心</li></a><a href="/p/tide_docs"><li>文档中心</li></a><a href="/p/tide_docs?slug=plugins"><li>插件开发</li></a><a href="/p/tide_docs?slug=themes"><li>主题开发</li></a><a href="/p/tide_daily-wallpaper"><li>每日壁纸</li></a></ul></div>
      <div class="col pc"><div class="group-head-link">项目</div><ul><a href="https://gitea.com/xkd/bbs" target="_blank" rel="noopener external nofollow"><li>源码仓库</li></a><a href="/api/site" target="_blank"><li>站点信息 API</li></a><a href="/more"><li>更多入口</li></a></ul></div>
      <div class="col social"><div class="group-head-link">联系我们</div><ul><li><a href="https://gitea.com/xkd/bbs" target="_blank" rel="noopener external nofollow" title="Gitea">${icon("link")}</a></li><li><a href="/feed.xml" title="RSS">${icon("cooperative-handshake")}</a></li></ul></div>
      <div class="foot"><div style="text-align:center;color:#999;padding:5px 0;">Copyright © 2026 Tide · MIT License</div></div>
    </div></footer>`;
  }
  function pagerHtml(route, totalPages, current, cls, urlFor) {
    if (!totalPages || totalPages <= 0) return "";
    const pageUrl = urlFor || ((p) => listUrl(route, { page: p }));
    current = Math.max(1, Math.min(current, totalPages));
    const pages = [];
    if (totalPages <= 5) { for (let i = 1; i <= totalPages; i++) pages.push(i); }
    else if (current <= 3) { pages.push(1, 2, 3, 4, 5, "…", totalPages); }
    else if (current >= totalPages - 2) { pages.push(1, "…", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages); }
    else { pages.push(1, "…", current - 1, current, current + 1, "…", totalPages); }
    let inner = "";
    inner += current > 1 ? `<a href="${pageUrl(current - 1)}" class="pager-prev"><div class="triangle-left"></div></a>` : `<span aria-disabled="true" class="pager-prev"><div class="triangle-left"></div></span>`;
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      if (p === "…") {
        const next = pages[i + 1];
        if (typeof next === "number") {
          inner += `<a href="${pageUrl(next)}" class="pager-pos" aria-label="page${next}"><span class="ellipsis">..</span>${next}</a>`;
          i++;
        } else {
          inner += `<span aria-disabled="true" class="pager-pos ellipsis">..</span>`;
        }
        continue;
      }
      if (p === current) inner += `<span href="${pageUrl(p)}" aria-label="page${p}" aria-current="page" class="pager-pos pager-cur">${p}</span>`;
      else inner += `<a href="${pageUrl(p)}" aria-label="page${p}" class="pager-pos">${p}</a>`;
    }
    inner += current < totalPages ? `<a href="${pageUrl(current + 1)}" rel="next" class="pager-next"><div class="triangle-right"></div></a>` : `<span aria-disabled="true" class="pager-next"><div class="triangle-right"></div></span>`;
    return `<div class="nsk-pager ${cls || ""}"><div role="navigation" aria-label="pagination">${inner}</div></div>`;
  }
  function postItemHtml(t, extraClass) {
    const u = t.user || {};
    const cat = t.category || {};
    const name = esc(displayName(u));
    const pin = t.pinned ? `<span title="置顶"><svg class="iconpark-icon pined circle-icon" style="width:15px;height:15px"><use href="#nsk-pin"></use></svg></span>` : "";
    const lastIcon = icon("lightning");
    const lastId = t.lastPostUserId || 0;
    const lastUser = t.__lastUser || (u.id && u.id === lastId ? u : null);
    return `<li class="post-list-item${extraClass ? " " + extraClass : ""}">
      <a href="/u/${u.id || 0}" title="${name}">${avatarImg(u)}</a>
      <div class="post-list-content">
        <div role="heading" aria-level="3" class="post-title"><a href="/t/${t.id}" title="${esc(t.title)}">${esc(t.title)}</a> ${pin}</div>
        <div class="post-info">
          <span class="info-item info-author">${icon("user")} <a href="/u/${u.id || 0}">${name}</a></span>
          <span class="info-item info-views">${icon("eyes")} <span title="${Number(t.views || 0)} views">${Number(t.views || 0)}</span></span>
          <span title="${Number(t.replyCount || 0)} comments" class="info-item info-comments-count">${icon("comments")} <span title="${Number(t.replyCount || 0)} comments">${Number(t.replyCount || 0)}</span></span>
          ${lastId ? `<span class="info-item info-last-commenter">${lastIcon} <a href="/u/${lastId}">${lastUser ? esc(displayName(lastUser)) : ("用户" + lastId)}</a></span>` : ""}
          <a href="/t/${t.id}" class="info-item info-last-comment-time"><time title="${dateTitle(t.lastPostAt || t.createdAt)}" datetime="${esc(dateAttr(t.lastPostAt || t.createdAt))}">${timeAgo(t.lastPostAt || t.createdAt)}</time></a>
          ${lastMobile ? "" : `<a href="/c/${encodeURIComponent(cat.slug || "")}" class="info-item post-category">${esc(cat.name || "")}</a>`}
        </div>
      </div>
    </li>`;
  }
  function renderShell(parts) {
    cleanupNodes();
    const holder = document.createElement("div");
    holder.innerHTML = parts.join("");
    while (holder.firstChild) {
      const node = holder.firstChild;
      holder.removeChild(node);
      if (node.nodeType === 1) {
        node.setAttribute("data-nsk", "");
        document.body.appendChild(node);
        nodes.push(node);
      }
    }
    const imageBox = document.createElement("div");
    imageBox.className = "image-box";
    imageBox.style.display = "none";
    imageBox.setAttribute("data-nsk", "");
    document.body.appendChild(imageBox);
    nodes.push(imageBox);
  }
  function bindCommon(site) {
    $$(".color-theme-switcher").forEach((el) => el.addEventListener("click", toggleTheme));
    $$("[data-nsk-logout]").forEach((link) => link.addEventListener("click", async (e) => {
      e.preventDefault();
      try { await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }); } catch (err) {}
      go("/");
    }));
    $$("form.search-box").forEach((form) => form.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = form.querySelector("input[name=q]");
      const q = input ? input.value.trim() : "";
      go(q ? "/?q=" + encodeURIComponent(q) : "/");
    }));
    const overlay = ensureSearchOverlay(lastCategories);
    const searchInput = overlay ? overlay.querySelector("#nsk-search-input") : null;
    let searchCategory = "";
    const historyKey = "nsk-search-history";
    const loadHistory = () => {
      try {
        const arr = JSON.parse(localStorage.getItem(historyKey) || "[]");
        return Array.isArray(arr) ? arr.filter((x) => typeof x === "string").slice(0, 10) : [];
      } catch (e) { return []; }
    };
    const saveHistory = (q) => {
      const arr = [q].concat(loadHistory().filter((x) => x !== q)).slice(0, 10);
      try { localStorage.setItem(historyKey, JSON.stringify(arr)); } catch (e) {}
    };
    const submitSearch = () => {
      if (!searchInput) return;
      const q = searchInput.value.trim();
      if (!q) { searchInput.focus(); return; }
      saveHistory(q);
      const cat = searchCategory;
      closeSearchOverlay();
      const base = cat ? "/c/" + encodeURIComponent(cat) : "/";
      go(base + "?q=" + encodeURIComponent(q));
    };
    const renderHistory = () => {
      if (!overlay) return;
      const box = overlay.querySelector(".search-history");
      const list = overlay.querySelector(".history-list");
      if (!list) return;
      const arr = loadHistory();
      list.innerHTML = arr.map((q) => `<div class="history-item" data-search-history="${esc(q)}"><span class="history-keyword">${esc(q)}</span><span class="history-scope-tag">帖子</span></div>`).join("");
      if (box) box.style.display = arr.length ? "block" : "none";
      $$(".history-item", list).forEach((item) => item.addEventListener("click", () => {
        if (searchInput) { searchInput.value = item.dataset.searchHistory || ""; submitSearch(); }
      }));
    };
    const openSearchOverlay = () => {
      if (!overlay) return;
      overlay.style.display = "flex";
      document.body.classList.add("nsk-search-open");
      const headerInput = document.getElementById("search-site2");
      if (headerInput && searchInput && !searchInput.value) searchInput.value = headerInput.value || "";
      renderHistory();
      setTimeout(() => { if (searchInput) { searchInput.focus(); searchInput.select(); } }, 30);
    };
    const closeSearchOverlay = () => {
      if (!overlay) return;
      overlay.style.display = "none";
      document.body.classList.remove("nsk-search-open");
    };
    if (overlay) {
      const closeBtn = overlay.querySelector(".glass-close");
      if (closeBtn) closeBtn.addEventListener("click", closeSearchOverlay);
      overlay.addEventListener("click", (e) => { if (e.target === overlay) closeSearchOverlay(); });
      const goBtn = overlay.querySelector(".glass-search-btn");
      if (goBtn) goBtn.addEventListener("click", submitSearch);
      overlay.querySelectorAll(".sub-pill").forEach((pill) => pill.addEventListener("click", () => {
        searchCategory = pill.dataset.searchCat || "";
        overlay.querySelectorAll(".sub-pill").forEach((p) => p.classList.toggle("active", p === pill));
      }));
      if (searchInput) searchInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submitSearch(); } });
      const clearBtn = overlay.querySelector(".clear-history-btn");
      if (clearBtn) clearBtn.addEventListener("click", () => { try { localStorage.removeItem(historyKey); } catch (e) {} renderHistory(); });
    }
    $$(".search-box .search-icon").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openSearchOverlay(); }));
    const mobileSearch = document.getElementById("mobile-search");
    if (mobileSearch) mobileSearch.addEventListener("click", openSearchOverlay);
    const onSearchKey = (e) => {
      if (overlay && overlay.style.display !== "none" && e.key === "Escape") { closeSearchOverlay(); return; }
      const tag = (document.activeElement && document.activeElement.tagName) || "";
      const typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (document.activeElement && document.activeElement.isContentEditable);
      if (!typing && ((e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k"))) {
        e.preventDefault(); openSearchOverlay();
      }
    };
    document.addEventListener("keydown", onSearchKey);
    disposers.push(() => document.removeEventListener("keydown", onSearchKey));
    const toggle = document.getElementById("toggle-left-panel");
    if (toggle) toggle.addEventListener("click", () => { if (drawerOpen) closeDrawer(true); else openDrawer(); });
    const mask = document.querySelector(".global-mask");
    if (mask) mask.addEventListener("click", () => closeDrawer(true));
    if (document.getElementById("left-slide-panel")) {
      const onKey = (e) => { if (e.key === "Escape" && drawerOpen) closeDrawer(true); };
      document.addEventListener("keydown", onKey);
      disposers.push(() => document.removeEventListener("keydown", onKey));
    }
    const topBtn = document.getElementById("back-to-top");
    const bottomBtn = document.getElementById("back-to-bottom");
    const parentBtn = document.getElementById("back-to-parent");
    if (parentBtn) parentBtn.addEventListener("click", () => { if (history.length > 1) history.back(); else location.href = "/"; });
    if (topBtn) topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    if (bottomBtn) bottomBtn.addEventListener("click", () => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" }));
    if (topBtn || bottomBtn) {
      const syncNav = () => {
        const y = window.scrollY;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (topBtn) topBtn.style.display = y > 300 ? "flex" : "none";
        if (bottomBtn) bottomBtn.style.display = max > 300 && y < max - 300 ? "flex" : "none";
      };
      window.addEventListener("scroll", syncNav, { passive: true });
      disposers.push(() => window.removeEventListener("scroll", syncNav));
      syncNav();
    }
    $$(".tide-media-music[data-src]").forEach((el) => {
      if (el.querySelector("audio")) return;
      const src = el.getAttribute("data-src");
      if (!src) return;
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "metadata";
      audio.src = src;
      el.appendChild(audio);
    });
    $$(".post-content img").forEach((img) => {
      if (!img.getAttribute("loading")) img.setAttribute("loading", "lazy");
      if (!img.getAttribute("decoding")) img.setAttribute("decoding", "async");
    });
    $$(".post-content pre").forEach((pre) => {
      if (pre.parentElement && pre.parentElement.classList.contains("code-copy-wrapper")) return;
      const wrapper = document.createElement("div");
      wrapper.className = "code-copy-wrapper";
      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(pre);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "code-copy-btn";
      btn.title = "复制代码";
      btn.setAttribute("aria-label", "复制代码");
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15V5a2 2 0 0 1 2-2h10"></path></svg>';
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(pre.innerText);
          btn.classList.add("copied");
          setTimeout(() => btn.classList.remove("copied"), 1200);
        } catch (e) {}
      });
      wrapper.appendChild(btn);
    });
    $$(".tide-whois-btn").forEach((btn) => btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const domain = btn.getAttribute("data-domain");
      if (domain) openWhois(domain);
    }));
    const imageBox = document.querySelector(".image-box");
    if (imageBox) {
      imageBox.addEventListener("click", () => { imageBox.style.display = "none"; imageBox.innerHTML = ""; });
      $$(".post-content img").forEach((img) => img.addEventListener("click", (e) => {
        e.stopPropagation();
        const clone = img.cloneNode(true);
        clone.removeAttribute("loading");
        imageBox.innerHTML = "";
        imageBox.appendChild(clone);
        imageBox.style.display = "block";
      }));
    }
  }
  function renderError(message) {
    renderShell([`<section id="nsk-frame" data-nsk><div id="nsk-body" class="nsk-container"><div id="nsk-body-left"><div class="nsk-error">${esc(message)}</div></div></div></section>`]);
  }
  async function renderHome(route, token) {
    const sp = new URLSearchParams({ page: String(route.page), size: "50" });
    if (route.category) sp.set("category", route.category);
    if (route.q) sp.set("q", route.q);
    if (route.tag) sp.set("tag", route.tag);
    sp.set("sort", route.sort === "new" ? "new" : "latest");
    const hotParams = new URLSearchParams({ page: "1", size: "5", sort: "hot" });
    if (route.category) hotParams.set("category", route.category);
    const [site, me, cats, list, hot] = await Promise.all([
      cachedApi("/site"),
      cachedApi("/auth/me").catch(() => null),
      cachedApi("/categories"),
      api("/topics?" + sp.toString()),
      cachedApi("/topics?" + hotParams.toString(), 30000).catch(() => ({ items: [] })),
    ]);
    if (token !== seq) return;
    const categories = cats.items || [];
    lastCategories = categories;
    const items = list.items || [];
    const hotItems = hot.items || [];
    const userMap = new Map();
    const trackUser = (u) => { if (u && u.id) userMap.set(u.id, u); };
    items.concat(hotItems).forEach((t) => trackUser(t.user));
    const missingLast = [...new Set(items.concat(hotItems).map((t) => t.lastPostUserId).filter((id) => id && !userMap.has(id)))];
    if (missingLast.length) {
      const fetched = await Promise.all(missingLast.map((id) => cachedApi("/users/" + id, 300000).then((d) => d.user).catch(() => null)));
      fetched.forEach(trackUser);
    }
    if (token !== seq) return;
    items.concat(hotItems).forEach((t) => { t.__lastUser = userMap.get(t.lastPostUserId) || (t.user && t.user.id === t.lastPostUserId ? t.user : null); });
    const newcomers = uniqueUsers(items.map((t) => t.user));
    const totalPages = Math.max(1, Math.ceil((list.total || 0) / 50));
    const mobile = isMobile();
    lastMobile = mobile;
    const sorter = `<div class="sorter">
      <a href="${listUrl(route, { sort: "latest", page: 1 })}" class="${route.sort === "new" ? "" : "selected"}">新评论</a>
      <a href="${listUrl(route, { sort: "new", page: 1 })}" class="${route.sort === "new" ? "selected" : ""}">新帖子</a>
    </div>`;
    let carousel = "";
    if (hotItems.length) {
      carousel = `<div class="topic-carousel-wrapper">
        <ul class="post-list topic-carousel-panel">
          ${hotItems.map((t, i) => postItemHtml(t, "topic-carousel-item" + (i === 0 ? " is-active" : ""))).join("")}
          <div class="carousel-mask"></div>
        </ul>
        <div class="topic-carousel-index-wrapper">${hotItems.map((t, i) => `<div class="topic-carousel-index-item${i === 0 ? " current-carousel-index-item" : ""}" data-index="${i}"></div>`).join("")}</div>
      </div>`;
    }
    const listHtml = items.length
      ? `<ul class="post-list">${items.map((t) => postItemHtml(t)).join("")}</ul>`
      : `<ul class="post-list"><li class="nsk-empty">这里还没有主题</li></ul>`;
    const main = `<div class="post-list-controler">${sorter}${pagerHtml(route, totalPages, route.page, "pager-top")}</div>
      ${carousel}
      ${listHtml}
      ${pagerHtml(route, totalPages, route.page, "pager-bottom")}`;
    renderShell([
      NS_SPRITE,
      headerHtml(site, categories, route, mobile),
      `<section id="nsk-frame" data-nsk><div id="nsk-body" class="nsk-container">
        ${leftPanelHtml(categories, route)}
        <div id="nsk-body-left">${main}</div>
        <div id="nsk-right-panel-container">${rightPanelHtml(site, me, categories, newcomers)}</div>
      </div></section>`,
      footerHtml(),
      fastNavHtml(),
      mobile ? drawerHtml(site, me, categories, route) : "",
    ]);
    bindCommon(site);
    if (hotItems.length > 1) {
      const carItems = $$(".topic-carousel-item");
      const dots = $$(".topic-carousel-index-item");
      let idx = 0;
      const show = (next) => {
        idx = (next + carItems.length) % carItems.length;
        carItems.forEach((el, i) => el.classList.toggle("is-active", i === idx));
        dots.forEach((el, i) => el.classList.toggle("current-carousel-index-item", i === idx));
      };
      dots.forEach((dot) => dot.addEventListener("click", () => show(Number(dot.dataset.index) || 0)));
      carouselTimer = setInterval(() => show(idx + 1), 5000);
    }
    document.title = (route.q ? `搜索 ${route.q} - ` : "") + (site.name || "潮汐 Tide");
  }
  function metaInfoHtml(u, when, floor, extraHtml, editedAt) {
    const name = esc(displayName(u));
    const role = u && u.role === "admin" ? `<span class="role-tag role-admin nsk-badge">管理员</span>` : "";
    const iso = when || "";
    let edited = "";
    if (editedAt) {
      const a = new Date(iso).getTime();
      const b = new Date(editedAt).getTime();
      if (isFinite(a) && isFinite(b) && b > a + 60000) {
        edited = `<span title="Edited ${dateTitle(editedAt)} by ${name}" class="date-updated">edited ${timeAgo(editedAt)}</span>`;
      }
    }
    return `<div class="nsk-content-meta-info">
      <div class="avatar-wrapper"><a title="${name}" href="/u/${u && u.id ? u.id : 0}">${avatarImg(u)}</a></div>
      <div>
        <div class="author-info"><a href="/u/${u && u.id ? u.id : 0}" class="author-name">${name}</a>${role}${extraHtml || ""}</div>
        <div class="content-info"><span class="date-created"><time title="${dateTitle(iso)}" datetime="${esc(dateAttr(iso))}">${timeAgo(iso)}</time></span>${edited}</div>
      </div>
      <div class="floor-link-wrapper"><a href="#${floor}" class="floor-link">#${floor}</a></div>
    </div>`;
  }
  function commentMenuHtml(likeId, kind, liked, likeCount, bookmark) {
    let html = `<div class="comment-menu">
      <div title="点赞" class="menu-item${liked ? " clicked" : ""}" data-nsk-like="${likeId}" data-nsk-like-kind="${kind}">${icon("good-one")}<span>${Number(likeCount || 0)}</span></div>
      <div title="加鸡腿" class="menu-item" data-nsk-menu-unsupported="1">${icon("chicken-leg")}<span>0</span></div>
      <div title="反对" class="menu-item" data-nsk-menu-unsupported="1">${icon("bad-one")}<span>0</span></div>`;
    if (bookmark !== undefined) {
      html += `<div title="收藏" class="menu-item${bookmark ? " clicked" : ""}" data-nsk-bookmark="${likeId}">${icon("star-6negdgdk")}<span>${bookmark ? 1 : 0}</span></div>`;
    }
    return html + `</div>`;
  }
  function authError(form, message) {
    const el = form.querySelector("[data-nsk-auth-error]");
    if (!el) return;
    el.textContent = message || "";
    el.style.display = message ? "block" : "none";
  }
  function bindAuth() {
    const login = $("[data-nsk-login]");
    const sms = document.querySelector("[data-nsk-sms]");
    if (sms) sms.addEventListener("click", (e) => { e.preventDefault(); alert("短信动态验证暂未开放，请使用密码登录。"); });
    if (login) login.addEventListener("submit", async (e) => {
      e.preventDefault();
      const identity = (login.querySelector("#stacked-email").value || "").trim();
      const password = login.querySelector("#stacked-password").value || "";
      if (!identity || !password) { authError(login, "请输入用户名/邮箱和密码"); return; }
      const btn = login.querySelector("button[type=submit]");
      if (btn) btn.disabled = true;
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identity, password, captchaToken: "" }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json || json.ok === false) throw new Error((json && json.error) || "登录失败");
        if (json.data && json.data.twoFactorRequired) {
          showTwoFactor(login, json.data.challenge || "");
          return;
        }
        const next = new URLSearchParams(location.search).get("next") || "/";
        go(next);
      } catch (err) {
        authError(login, err.message || "登录失败");
        if (btn) btn.disabled = false;
      }
    });
    function showTwoFactor(loginForm, challenge) {
      const panel = loginForm.closest("#login-panel");
      if (!panel) return;
      panel.innerHTML = `<form class="pure-form pure-form-stacked" data-nsk-2fa>
        <fieldset>
          <legend>两步验证</legend>
          <label for="stacked-otp">验证码 / 恢复码</label>
          <input id="stacked-otp" type="text" inputmode="numeric" autocomplete="one-time-code" placeholder="000000 或 xxxx-xxxx">
          <div class="nsk-form-error" data-nsk-auth-error style="display:none"></div>
          <div class="login-btn-group"><button type="submit" class="pure-button"> 验证 </button><span><a href="/login">返回登录</a></span></div>
        </fieldset>
      </form>`;
      const form = panel.querySelector("[data-nsk-2fa]");
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const code = (form.querySelector("#stacked-otp").value || "").trim();
        if (!code) { authError(form, "请输入验证码或恢复码"); return; }
        const btn = form.querySelector("button[type=submit]");
        if (btn) btn.disabled = true;
        try {
          const res = await fetch("/api/auth/2fa/verify", {
            method: "POST", credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ challenge, code }),
          });
          const json = await res.json().catch(() => null);
          if (!res.ok || !json || json.ok === false) throw new Error((json && json.error) || "验证失败");
          const next = new URLSearchParams(location.search).get("next") || "/";
          go(next);
        } catch (err) {
          authError(form, err.message || "验证失败");
          if (btn) btn.disabled = false;
        }
      });
    }
    const reg = $("[data-nsk-register]");
    if (reg) reg.addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = (reg.querySelector("#stacked-username").value || "").trim();
      const email = (reg.querySelector("#stacked-email").value || "").trim();
      const password = reg.querySelector("#stacked-password").value || "";
      const confirm = reg.querySelector("#password-reinput").value || "";
      if (!username || !email || !password) { authError(reg, "请填写用户名、邮箱和密码"); return; }
      if (password !== confirm) { authError(reg, "两次输入的密码不一致"); return; }
      const method = reg.querySelector("input[name=contact-method]:checked");
      if (method && method.value === "phone") { authError(reg, "手机号验证暂未开放，请选择邮箱验证"); return; }
      const agree = reg.querySelector("#agree-tos");
      if (agree && !agree.checked) { authError(reg, "请先勾选同意服务条款协议"); return; }
      const btn = reg.querySelector("button[type=submit]");
      if (btn) btn.disabled = true;
      try {
        const res = await fetch("/api/auth/register", {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, email, password, captchaToken: "" }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json || json.ok === false) throw new Error((json && json.error) || "注册失败");
        if (json.data && json.data.verificationRequired) {
          authError(reg, "注册成功，请先完成邮箱验证后再登录");
          if (btn) btn.disabled = false;
          return;
        }
        go("/");
      } catch (err) {
        authError(reg, err.message || "注册失败");
        if (btn) btn.disabled = false;
      }
    });
  }
  async function renderProfile(route, token) {
    const [site, me, cats, profile] = await Promise.all([
      cachedApi("/site"),
      cachedApi("/auth/me").catch(() => null),
      cachedApi("/categories"),
      api("/users/" + route.id),
    ]);
    if (token !== seq) return;
    const categories = cats.items || [];
    lastCategories = categories;
    const mobile = isMobile();
    lastMobile = mobile;
    const u = profile.user || {};
    const topics = profile.topics || [];
    const replies = profile.replies || [];
    const section = location.hash === "#/discussions" ? "discussions" : location.hash === "#/comments" ? "comments" : "general";
    const tab = (key, label) => `<a href="#/${key}" class="select-item${section === key ? " router-link-active" : ""}">${label}</a>`;
    const createdMs = new Date(u.createdAt || "").getTime();
    const joinDays = isFinite(createdMs) ? Math.max(0, Math.floor((Date.now() - createdMs) / 86400000)) : 0;
    const level = u.level || Math.max(1, Math.floor(Math.sqrt(Number(u.points || 0) / 10)) + 1);
    const card = (ic, name, value, href) => {
      const inner = `<div>${icon(ic)}<div class="name">${name}</div><div class="value">${esc(value)}</div></div>`;
      return href ? `<a href="${href}" class="card-item">${inner}</a>` : `<div class="card-item">${icon(ic)}<div class="name">${name}</div><div class="value">${esc(value)}</div></div>`;
    };
    let content = "";
    if (section === "discussions") {
      content = `<div class="discussion-wrapper">${topics.length ? topics.map((t) => `<a class="discussion-item" href="/t/${t.id}"><p>${esc(t.title || "")}</p><p><time title="${dateTitle(t.lastPostAt || t.createdAt)}" datetime="${esc(dateAttr(t.lastPostAt || t.createdAt))}">${timeAgo(t.lastPostAt || t.createdAt)}</time></p></a>`).join("") : `<p>暂无主题</p>`}</div>`;
    } else if (section === "comments") {
      content = `<div class="discussion-wrapper">${replies.length ? replies.map((r) => `<a class="discussion-item" href="/t/${r.topicId || 0}"><p>${esc(r.excerpt || r.rawBody || r.body || "")}</p><p><time title="${dateTitle(r.createdAt)}" datetime="${esc(dateAttr(r.createdAt))}">${timeAgo(r.createdAt)}</time></p></a>`).join("") : `<p>暂无评论</p>`}</div>`;
    } else {
      const cards = [
        `<div class="card-item">${icon("stopwatch-start")}<div class="name">加入天数</div><div class="value">${joinDays}</div></div>`,
        `<div class="card-item">${icon("level")}<div class="name">等级</div><div class="value">${level}</div></div>`,
        `<div class="card-item">${icon("chicken-leg")}<div class="name">鸡腿数目</div><div class="value">${Number(u.coins || 0)}</div></div>`,
        card("edit", "主题帖数", Number(u.topicCount || topics.length), "#/discussions"),
        card("comments-6ncdh3ka", "评论数目", Number(u.postCount || 0), "#/comments"),
      ].join("");
      const bio = u.bio ? `<p>${esc(u.bio)}</p>` : "";
      content = `<div class="hr"></div><div class="card-block">${cards}</div><div class="readme post-content"><div>${bio || "<p></p>"}</div></div>`;
    }
    const name = esc(displayName(u));
    const roleBadge = u.role === "admin" ? `<span class="MItem role-tag role-admin">管理</span>` : "";
    const profileHtml = `<div class="nsk-container">
      <div class="head-container">
        ${avatarImg(u, "avatar")}
        <div class="word"><h1 class="username">${name} ${roleBadge}</h1><p>${esc(u.bio || "")}</p></div>
      </div>
      <div class="selector">${tab("general", "概况")}${tab("discussions", "主题帖")}${tab("comments", "评论")}${content}</div>
    </div>`;
    renderShell([
      NS_SPRITE,
      headerHtml(site, categories, route, mobile),
      `<section id="nsk-frame" data-nsk><div id="nsk-frame-block"></div>${profileHtml}</section>`,
      footerHtml(),
      fastNavHtml(),
      mobile ? drawerHtml(site, me, categories, route) : "",
    ]);
    bindCommon(site);
    const onHash = () => render();
    window.addEventListener("hashchange", onHash);
    disposers.push(() => window.removeEventListener("hashchange", onHash));
    document.title = name + " - " + (site.name || "潮汐 Tide");
  }
  async function renderAuth(route, token) {
    const [site, me, cats] = await Promise.all([
      cachedApi("/site"),
      cachedApi("/auth/me").catch(() => null),
      cachedApi("/categories"),
    ]);
    if (token !== seq) return;
    const categories = cats.items || [];
    lastCategories = categories;
    const mobile = isMobile();
    lastMobile = mobile;
    if (route.type === "login") {
      const main = `<div id="nsk-body-left-block"><div id="login-panel">
        <form class="pure-form pure-form-stacked" data-nsk-login>
          <fieldset>
            <legend>登录</legend>
            <label for="stacked-email">用户名/邮箱</label>
            <input type="text" id="stacked-email" name="identity" placeholder="Email" autocomplete="username">
            <label for="stacked-password">密码</label>
            <input type="password" id="stacked-password" name="password" placeholder="Password" autocomplete="current-password">
            <div class="nsk-form-error" data-nsk-auth-error style="display:none"></div>
            <div class="login-btn-group"><button type="submit" class="pure-button"> 登录 </button><span><a href="/forgot-password" style="margin-right: 8px;">邮箱动态验证</a><a href="/login" style="margin-right: 8px;" data-nsk-sms>短信动态验证</a></span></div>
          </fieldset>
        </form>
      </div></div>`;
      renderShell([
        NS_SPRITE,
        headerHtml(site, categories, route, mobile),
        `<section id="nsk-frame" data-nsk><div id="nsk-body" class="nsk-container">
          ${leftPanelHtml(categories, route)}
          <div id="nsk-body-left">${main}</div>
          <div id="nsk-right-panel-container">${rightPanelHtml(site, me, categories, [])}</div>
        </div></section>`,
        footerHtml(),
        fastNavHtml(),
        mobile ? drawerHtml(site, me, categories, route) : "",
      ]);
      bindCommon(site);
      bindAuth();
      document.title = (site.name || "潮汐 Tide") + "-登录";
      return;
    }
    document.body.classList.remove("bg1");
    document.body.classList.add("bg2");
    const main = `<div id="register" class="nsk-container">
      <h1>注册</h1>
      <form class="pure-form" data-nsk-register>
        <fieldset>
          <legend>用户名</legend>
          <input id="stacked-username" type="text" autocomplete="username">
          <span class="pure-form-message"> 用户名长度范围在 2-24 个字符内，且只能包含中文、英文、数字和 "-" </span>
        </fieldset>
        <fieldset>
          <legend>密码</legend>
          <input id="stacked-password" type="password" autocomplete="new-password">
          <span class="pure-form-message"> 密码至少 8 位 </span>
          <label for="password-reinput">确认密码</label>
          <input id="password-reinput" type="password" autocomplete="new-password">
        </fieldset>
        <fieldset>
          <legend>选择联系方式</legend>
          <div class="contact-methods">
            <label class="pure-radio"><input type="radio" name="contact-method" value="email" checked><span>邮箱验证</span></label>
            <label class="pure-radio"><input type="radio" name="contact-method" value="phone"><span>手机号验证</span></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>邮箱验证</legend>
          <input id="stacked-email" type="email" placeholder="Email" autocomplete="email">
          <span class="pure-form-message"> 用于登录、找回密码和通知 </span>
        </fieldset>
        <fieldset>
          <legend>邀请码</legend>
          <input id="invite-code" type="text" placeholder="可选">
          <div class="pure-form-message"> 选填，Tide 当前不使用邀请码 </div>
        </fieldset>
        <fieldset>
          <legend>服务协议</legend>
          <input id="agree-tos" type="checkbox">
          <label for="agree-tos"> 同意 </label>
          <a id="TermsOfService" href="/about"> 服务条款协议 </a>
        </fieldset>
        <div class="nsk-form-error" data-nsk-auth-error style="display:none"></div>
        <button type="submit" class="btn">提交注册</button>
      </form>
    </div>`;
    renderShell([
      NS_SPRITE,
      headerHtml(site, categories, route, mobile),
      `<section id="nsk-frame" data-nsk><div id="nsk-frame-block">${main}</div></section>`,
      footerHtml(),
      fastNavHtml(),
      mobile ? drawerHtml(site, me, categories, route) : "",
    ]);
    bindCommon(site);
    bindAuth();
    document.title = (site.name || "潮汐 Tide") + "-注册";
  }
  async function renderTopic(route, token) {
    const [site, me, cats, detail] = await Promise.all([
      cachedApi("/site"),
      cachedApi("/auth/me").catch(() => null),
      cachedApi("/categories"),
      api("/topics/" + route.id),
    ]);
    if (token !== seq) return;
    const categories = cats.items || [];
    lastCategories = categories;
    const topic = detail.topic || {};
    const allPosts = detail.posts || [];
    const commentPageSize = 14;
    const totalCommentPages = Math.max(1, Math.ceil(allPosts.length / commentPageSize));
    const topicPage = Math.min(Math.max(1, route.page || 1), totalCommentPages);
    const posts = allPosts.slice((topicPage - 1) * commentPageSize, topicPage * commentPageSize);
    const newcomers = uniqueUsers([detail.topic && detail.topic.user].concat(allPosts.map((p) => p.user)));
    const mobile = isMobile();
    lastMobile = mobile;
    const cat = topic.category || {};
    const u = topic.user || {};
    const name = esc(displayName(u));
    const pinned = topic.pinned ? ` <span title="置顶"><svg class="iconpark-icon pined circle-icon" style="width:15px;height:15px"><use href="#nsk-pin"></use></svg></span>` : "";
    const gated = topic.gated;
    const body = gated
      ? `<div class="nsk-error">${esc(topic.gatedReason || "登录后可见主题内容")}</div>`
      : (topic.bodyHtml || `<p>${esc(topic.rawBody || "")}</p>`);
    let opEdited = "";
    {
      const a = new Date(topic.createdAt || "").getTime();
      const b = new Date(topic.updatedAt || "").getTime();
      if (isFinite(a) && isFinite(b) && b > a + 60000) {
        opEdited = `<span title="Edited ${dateTitle(topic.updatedAt)} by ${name}" class="date-updated">edited ${timeAgo(topic.updatedAt)}</span>`;
      }
    }
    const opMeta = `<div class="nsk-content-meta-info">
      <div class="avatar-wrapper"><a title="${name}" href="/u/${u.id || 0}">${avatarImg(u)}</a></div>
      <div>
        <div class="author-info"><a href="/u/${u.id || 0}" class="author-name">${name}</a><span class="is-poster role-tag nsk-badge">楼主</span>${u.role === "admin" ? `<span class="role-tag role-admin nsk-badge">管理员</span>` : ""}</div>
        <div class="content-info"><span class="date-created"><time title="${dateTitle(topic.createdAt)}" datetime="${esc(dateAttr(topic.createdAt))}">${timeAgo(topic.createdAt)}</time></span>${opEdited} <span class="content-category"> in <a href="/c/${encodeURIComponent(cat.slug || "")}">${esc(cat.name || "")}</a></span></div>
      </div>
      <div class="floor-link-wrapper"><a href="#0" class="floor-link">#0</a></div>
    </div>`;
    const op = `<div class="nsk-post-wrapper"><div class="nsk-post">
      <div class="post-title"><h1><a href="/t/${topic.id}" class="post-title-link">${esc(topic.title || "")}</a>${pinned}</h1></div>
      <div id="0" data-comment-id="${topic.id}" class="content-item" style="position: relative;">
        ${opMeta}
        <article class="post-content">${body}</article>
        <div class="topic-warning"></div>
        ${commentMenuHtml(topic.id, "topic", detail.liked, topic.likeCount, !!detail.bookmarked)}
      </div>
      <div class="comment-container">
        ${allPosts.length > 0 && totalCommentPages > 1 ? `<div style="padding: 2px 0; display: flex; justify-content: flex-end;">${pagerHtml(route, totalCommentPages, topicPage, "post-top-pager", (p) => "/t/" + topic.id + (p > 1 ? "?page=" + p : ""))}</div>` : ""}
        <ul class="comments">
        ${posts.map((p) => {
          const pu = p.user || {};
          const poster = pu.id && pu.id === topic.userId ? `<span class="is-poster role-tag nsk-badge">楼主</span>` : "";
          const cmeta = metaInfoHtml(pu, p.createdAt, p.floor, poster, p.updatedAt);
          const menu = commentMenuHtml(p.id, "post", !!(detail.likedPosts || []).includes(p.id), p.likeCount);
          const replyHtml = p.replyTo && !String(p.bodyHtml || "").includes("@" + displayName(p.replyTo))
            ? `<p>@<a href="/u/${p.replyTo.id}">${esc(displayName(p.replyTo))}</a></p>` : "";
          return `<li data-comment-id="${p.id}" id="${p.floor}" class="content-item">${cmeta}<article class="post-content">${replyHtml}${p.bodyHtml || ""}</article><div class="topic-warning"></div>${menu}</li>`;
        }).join("")}
      </ul>
      ${allPosts.length === 0 ? `<div class="nsk-empty">还没有评论</div>` : ""}
      ${allPosts.length > 0 && totalCommentPages > 1 ? `<div style="padding: 2px 0; display: flex; justify-content: flex-end;">${pagerHtml(route, totalCommentPages, topicPage, "post-bottom-pager", (p) => "/t/" + topic.id + (p > 1 ? "?page=" + p : ""))}</div>` : ""}
      ${me ? `<form class="md-editor" data-nsk-reply-form data-topic="${topic.id}">
        <div class="tab-select">评论</div>
        <div class="mde-toolbar"></div>
        <div class="content-area"><textarea id="markdown-input" name="body" placeholder="写下你的回复..." required></textarea></div>
        <div class="topic-select"><label>支持 Markdown</label><button class="submit btn" type="submit">发表评论</button></div>
      </form>` : `<div class="login-notes" style="padding:5px;"><a href="/login" style="color:#2ea44f">登录</a> 或者 <a href="/register" style="color:#2ea44f">注册</a> 后评论.</div>`}
      </div>
    </div></div>`;
    renderShell([
      NS_SPRITE,
      headerHtml(site, categories, route, mobile),
      `<section id="nsk-frame" data-nsk><div id="nsk-body" class="nsk-container">
        ${leftPanelHtml(categories, route)}
        <div id="nsk-body-left">${op}</div>
        <div id="nsk-right-panel-container">${rightPanelHtml(site, me, categories, newcomers)}</div>
      </div></section>`,
      footerHtml(),
      fastNavHtml(),
      mobile ? drawerHtml(site, me, categories, route) : "",
    ]);
    bindCommon(site);
    bindTopicActions(topic);
    document.title = (topic.title ? topic.title + " - " : "") + (site.name || "潮汐 Tide");
  }
  function bindTopicActions(topic) {
    $$("[data-nsk-like]").forEach((el) => el.addEventListener("click", async () => {
      const id = el.dataset.nskLike;
      const kind = el.dataset.nskLikeKind;
      const path = kind === "topic" ? `/topics/${id}/like` : `/posts/${id}/like`;
      try {
        const data = await api(path);
        el.classList.toggle("clicked", !!data.liked);
        const count = el.querySelector("span");
        if (count) count.textContent = String(kind === "topic" ? data.likeCount : data.likeCount);
      } catch (e) { alert(e.message || "操作失败"); }
    }));
    const bm = $("[data-nsk-bookmark]");
    if (bm) bm.addEventListener("click", async () => {
      try {
        const data = await api(`/topics/${bm.dataset.nskBookmark}/bookmark`);
        bm.classList.toggle("clicked", !!data.bookmarked);
        const span = bm.querySelector("span");
        if (span) span.textContent = data.bookmarked ? "1" : "0";
      } catch (e) { alert(e.message || "操作失败"); }
    });
    const form = $("[data-nsk-reply-form]");
    if (form) form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const ta = form.querySelector("textarea");
      const body = ta ? ta.value.trim() : "";
      if (!body) return;
      const btn = form.querySelector("button");
      if (btn) btn.disabled = true;
      try {
        const res = await fetch(`/api/topics/${form.dataset.topic}/posts`, {
          method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json || json.ok === false) throw new Error((json && json.error) || "回复失败");
        location.reload();
      } catch (err) {
        if (btn) btn.disabled = false;
        alert(err.message || "回复失败");
      }
    });
  }
  async function render() {
    const token = ++seq;
    const route = parseRoute();
    if (!route) { teardown(); return; }
    document.documentElement.classList.remove("nsk-fallback");
    ensureStyle();
    document.body.classList.add("nsk-live", "bg1");
    syncBodyTheme();
    try {
      if (route.type === "list") await renderHome(route, token);
      else if (route.type === "topic") await renderTopic(route, token);
      else if (route.type === "login" || route.type === "register") await renderAuth(route, token);
      else if (route.type === "profile") await renderProfile(route, token);
    } catch (e) {
      if (token === seq) renderError(e.message || "页面加载失败");
    }
  }
  async function mount(ctx) {
    const route = parseRoute();
    if (!route) { teardown(); return; }
    await render();
  }
  function unmount() { teardown(); }
  window.addEventListener("popstate", () => { setTimeout(render, 0); });
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (document.body.classList.contains("nsk-live") && isMobile() !== lastMobile) render();
    }, 200);
  });
  window.TideTheme = {
    mount,
    unmount,
    __ns: ref,
  };
})();
