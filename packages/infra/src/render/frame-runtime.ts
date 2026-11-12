/**
 * design-frame/1 runtime: the only script that ever runs inside the editor frame.
 * It is inlined into the srcdoc and allowed by its SHA-256 hash in the frame CSP.
 * - Waits for one `init` message carrying a MessageChannel port and the nonce that the
 *   server embedded in the srcdoc; ignores everything else; then talks only over the port.
 * - Renders sanitised HTML + CSS, highlights/selects elements by data-aid, supports
 *   in-place text editing, and exports the rendered DOM as a layer-tree/1 document.
 * - Never uses window.parent.postMessage with a wildcard target.
 */
import { createHash } from "node:crypto";
import { ICONS } from "./icons";

const source = String.raw`(function(){
"use strict";
var NONCE=document.documentElement.getAttribute("data-nonce");
var ICONS=__ICONS__;
var port=null,editMode=false,selected=null,hovered=null,editing=null;
var TEXT_TAGS={H1:1,H2:1,H3:1,H4:1,H5:1,H6:1,P:1,SPAN:1,A:1,BUTTON:1,LI:1,LABEL:1,STRONG:1,B:1,SMALL:1,FIGCAPTION:1,BLOCKQUOTE:1,TD:1,TH:1,CODE:1,MARK:1};
function svg(n){var b=ICONS[n]||ICONS.sparkle;return '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+b+'</svg>';}
function send(m){if(port)port.postMessage(m);}
function onInit(e){
  var d=e.data;
  if(!d||d.type!=="init"||d.protocol!=="design-frame/1"||d.nonce!==NONCE||!e.ports||!e.ports[0])return;
  window.removeEventListener("message",onInit);
  port=e.ports[0];port.onmessage=onPort;port.start();
  send({type:"ready",nonce:NONCE});
}
window.addEventListener("message",onInit);
var root=document.getElementById("aitherly-root"),styleEl=document.getElementById("aitherly-ds"),hl=document.getElementById("aitherly-hl"),hv=document.getElementById("aitherly-hv");
function icons(){var els=root.querySelectorAll("i[data-icon]");for(var i=0;i<els.length;i++){var n=els[i].getAttribute("data-icon");els[i].innerHTML=svg(n);}}
function byAid(a){return a?root.querySelector('[data-aid="'+a.replace(/[^a-z0-9]/g,"")+'"]'):null;}
function place(box,el){if(!el){box.style.display="none";return;}var r=el.getBoundingClientRect();box.style.display="block";box.style.transform="translate("+(r.left+window.scrollX)+"px,"+(r.top+window.scrollY)+"px)";box.style.width=r.width+"px";box.style.height=r.height+"px";}
function report(){send({type:"rendered",height:Math.ceil(document.documentElement.scrollHeight)});}
var STY=["color","background-color","font-size","font-weight","text-align","padding","margin","border-radius","gap","letter-spacing","line-height","border-color","border-width","width","max-width"];
function describe(el){
  if(!el){send({type:"select",aid:null});return;}
  var cs=getComputedStyle(el),st={};for(var i=0;i<STY.length;i++){st[STY[i]]=cs.getPropertyValue(STY[i]).slice(0,120);}
  var inline={};for(var j=0;j<el.style.length;j++){var p=el.style[j];inline[p]=el.style.getPropertyValue(p);}
  st.__inline=JSON.stringify(inline).slice(0,119);
  var r=el.getBoundingClientRect();
  var hasEl=false;for(var k=0;k<el.children.length;k++){if(el.children[k].tagName!=="BR"&&!el.children[k].hasAttribute("data-icon")){hasEl=true;break;}}
  send({type:"select",aid:el.getAttribute("data-aid"),tag:el.tagName.toLowerCase(),text:(el.textContent||"").trim().slice(0,2000),editableText:!!TEXT_TAGS[el.tagName]&&!hasEl,styles:st,rect:{x:r.left,y:r.top,width:r.width,height:r.height}});
}
function select(el){selected=el;place(hl,el);describe(el);}
function onPort(e){
  var m=e.data;if(!m||typeof m.type!=="string")return;
  if(m.type==="set"&&typeof m.html==="string"&&typeof m.css==="string"){
    var keep=selected&&selected.getAttribute("data-aid");
    styleEl.textContent=m.css;root.innerHTML=m.html;icons();
    selected=keep?byAid(keep):null;place(hl,selected);if(selected)describe(selected);
    requestAnimationFrame(report);
  }else if(m.type==="edit-mode"){editMode=!!m.on;document.documentElement.classList.toggle("edit",editMode);if(!editMode){place(hl,null);place(hv,null);}}
  else if(m.type==="select"){select(byAid(m.aid));if(selected)selected.scrollIntoView({block:"nearest"});}
  else if(m.type==="export"&&m.format==="layer-tree/1"){send({type:"export-result",requestId:String(m.requestId).slice(0,40),tree:walk(root.firstElementChild||root)});}
}
function aidOf(t){while(t&&t!==root){if(t.nodeType===1&&t.hasAttribute("data-aid"))return t;t=t.parentNode;}return null;}
document.addEventListener("mousemove",function(e){if(!editMode||editing)return;var el=aidOf(e.target);if(el!==hovered){hovered=el;place(hv,el);send({type:"hover",aid:el?el.getAttribute("data-aid"):null});}});
document.addEventListener("mouseleave",function(){hovered=null;place(hv,null);});
document.addEventListener("click",function(e){if(!editMode)return;e.preventDefault();e.stopPropagation();if(editing)return;select(aidOf(e.target));},true);
document.addEventListener("submit",function(e){e.preventDefault();},true);
document.addEventListener("dblclick",function(e){
  if(!editMode)return;var el=aidOf(e.target);if(!el||!TEXT_TAGS[el.tagName])return;
  for(var k=0;k<el.children.length;k++){if(el.children[k].tagName!=="BR"&&!el.children[k].hasAttribute("data-icon"))return;}
  e.preventDefault();editing=el;var before=el.textContent;el.setAttribute("contenteditable","plaintext-only");el.focus();
  var range=document.createRange();range.selectNodeContents(el);var s=getSelection();s.removeAllRanges();s.addRange(range);
  function done(commit){el.removeAttribute("contenteditable");el.removeEventListener("blur",onBlur);el.removeEventListener("keydown",onKey);editing=null;
    var v=(el.textContent||"").replace(/\s+/g," ").trim();if(commit&&v&&v!==before.trim()){send({type:"text-commit",aid:el.getAttribute("data-aid"),value:v.slice(0,2000)});}else{el.textContent=before;icons();}}
  function onBlur(){done(true);}function onKey(ev){if(ev.key==="Enter"&&!ev.shiftKey){ev.preventDefault();el.blur();}else if(ev.key==="Escape"){ev.preventDefault();el.removeEventListener("blur",onBlur);done(false);}}
  el.addEventListener("blur",onBlur);el.addEventListener("keydown",onKey);
});
if(window.ResizeObserver){new ResizeObserver(function(){report();place(hl,selected);}).observe(document.body);}
window.addEventListener("scroll",function(){place(hl,selected);place(hv,hovered);},{passive:true});
var cv=document.createElement("canvas").getContext("2d");
function rgba(c){if(!c||c==="transparent")return null;cv.fillStyle="#000";cv.fillStyle=c;var v=cv.fillStyle;var m;
  if(v.charAt(0)==="#"){var n=parseInt(v.slice(1),16);return{r:((n>>16)&255)/255,g:((n>>8)&255)/255,b:(n&255)/255,a:1};}
  m=v.match(/rgba?\(([^)]+)\)/);if(!m)return null;var p=m[1].split(",").map(function(x){return parseFloat(x);});
  var a=p.length>3?p[3]:1;if(a===0)return null;return{r:p[0]/255,g:p[1]/255,b:p[2]/255,a:a};}
function px(v){return Math.round((parseFloat(v)||0)*100)/100;}
function walk(el){
  var r=el.getBoundingClientRect(),cs=getComputedStyle(el),node;
  var ox=window.scrollX,oy=window.scrollY;
  var base={name:(el.getAttribute("data-role")||el.tagName.toLowerCase()),aid:el.getAttribute("data-aid")||undefined,x:px(r.left+ox),y:px(r.top+oy),width:px(r.width),height:px(r.height)};
  if(el.hasAttribute("data-icon")){var s=el.querySelector("svg");node=Object.assign({type:"SVG",svg:s?s.outerHTML:""},base);node.name="icon/"+el.getAttribute("data-icon");return node;}
  if(el.tagName==="IMG"){return Object.assign({type:"IMAGE"},base);}
  var fill=rgba(cs.backgroundColor);
  var onlyText=el.childNodes.length>0;for(var i=0;i<el.childNodes.length;i++){var c=el.childNodes[i];if(c.nodeType===1&&!(c.tagName==="BR"))onlyText=false;}
  if(onlyText&&(el.textContent||"").trim()){
    node=Object.assign({type:"TEXT",text:{characters:(el.textContent||"").replace(/\s+/g," ").trim(),fontFamily:cs.fontFamily.split(",")[0].replace(/['"]/g,"").trim(),fontSize:px(cs.fontSize),fontWeight:parseInt(cs.fontWeight,10)||400,lineHeight:cs.lineHeight==="normal"?Math.round(px(cs.fontSize)*1.2):px(cs.lineHeight),align:cs.textAlign,color:rgba(cs.color)||{r:0,g:0,b:0,a:1}}},base);
    if(fill){node.type="FRAME";node.fills=[{type:"SOLID",color:fill}];node.children=[Object.assign({type:"TEXT",text:node.text},base,{name:"label"})];delete node.text;}
    return node;
  }
  node=Object.assign({type:"FRAME"},base);
  if(fill)node.fills=[{type:"SOLID",color:fill}];
  var bw=px(cs.borderTopWidth);var bc=rgba(cs.borderTopColor);if(bw>0&&bc&&cs.borderTopStyle!=="none")node.strokes=[{color:bc,weight:bw}];
  var rad=px(cs.borderTopLeftRadius);if(rad)node.radius=rad;
  if(cs.display.indexOf("flex")>=0){node.layout={mode:cs.flexDirection.indexOf("column")===0?"VERTICAL":"HORIZONTAL",gap:px(cs.columnGap)||px(cs.rowGap)||0,padding:[px(cs.paddingTop),px(cs.paddingRight),px(cs.paddingBottom),px(cs.paddingLeft)]};}
  var kids=[];for(var j=0;j<el.children.length;j++){var ch=el.children[j];if(ch.tagName==="BR")continue;var k=walk(ch);if(k&&k.width>0&&k.height>0)kids.push(k);}
  if(kids.length)node.children=kids;
  return node;
}
})();`;

export const FRAME_RUNTIME = source.replace("__ICONS__", JSON.stringify(ICONS));
export const FRAME_RUNTIME_HASH = `sha256-${createHash("sha256").update(FRAME_RUNTIME).digest("base64")}`;
