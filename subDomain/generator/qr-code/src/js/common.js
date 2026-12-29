(function(){
  'use strict';
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
  const i18n = window.__I18N__ || {};
  function text(id, value){ const el=$('#'+id); if(el) el.textContent=value; return el; }
  async function copy(value){
    try { await navigator.clipboard.writeText(String(value)); }
    catch(e){ const ta=document.createElement('textarea'); ta.value=String(value); document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
    return true;
  }
  function download(blob, name){ const a=document.createElement('a'); const u=URL.createObjectURL(blob); a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),1000); }
  function bytes(n){ if(n<1024) return n+' B'; if(n<1048576) return (n/1024).toFixed(1)+' KB'; return (n/1048576).toFixed(2)+' MB'; }
  function showError(id, message){ const el=text(id,message||i18n.error||'Error'); if(el) el.hidden=false; }
  function hideError(id){ const el=$('#'+id); if(el) el.hidden=true; }
  function format(n, digits=2){ return Number(n).toLocaleString(undefined,{maximumFractionDigits:digits}); }
  function safeJson(value){ return JSON.stringify(value).replace(/</g,'\\u003c'); }
  window.itool007={ $, $$, i18n, text, copy, download, bytes, showError, hideError, format, safeJson };
  const copyBtn=$('#copy'), downloadBtn=$('#download');
  function output(){ return $('.result pre') || $('pre'); }
  function sync(){ const v=output()?.textContent.trim(); if(copyBtn) copyBtn.disabled=!v; if(downloadBtn) downloadBtn.disabled=!v; }
  if(copyBtn) copyBtn.addEventListener('click',async()=>{await copy(output()?.textContent||'');copyBtn.textContent=i18n.copied||'Copied';setTimeout(()=>copyBtn.textContent=i18n.copy||'Copy',1200);});
  if(downloadBtn) downloadBtn.addEventListener('click',()=>{const v=output()?.textContent||'';download(new Blob([v],{type:'text/plain;charset=utf-8'}),'result.txt');});
  new MutationObserver(sync).observe(document.body,{subtree:true,childList:true,characterData:true});
  sync();
})();
