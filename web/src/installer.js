(function(){
var D=document,f='font:18px sans-serif;padding:12px;',a,b;
function E(t,s,x){var e=D.createElement(t);e.style.cssText=f+s;e.textContent=x;b.appendChild(e);return e}
function ok(t){return t.indexOf('__bpad')>-1&&t.indexOf('bpad.v1')>-1}
b=D.createElement('div');b.style.cssText=f+'position:fixed;inset:0;z-index:2147483647;background:black;color:white;display:grid;place-content:center;gap:12px';D.documentElement.appendChild(b);
E('div','','Segure na caixa e toque em Colar');
a=E('textarea','width:80vw;height:30vh','');
function got(t){
t=t.trim();
if(t.indexOf('javascript:')==0)t=decodeURIComponent(t.slice(11));
if(!ok(t))return alert('Incompleto: '+t.length+' letras');
localStorage['bpad.c2']=t;b.remove();alert('Pronto! Use o favorito Controle.')
}
a.onpaste=function(e){e.preventDefault();got(e.clipboardData.getData('text'))};
a.oninput=function(){ok(a.value)&&got(a.value)};
E('button','','Colar direto').onpointerup=function(){navigator.clipboard.readText().then(got,alert)};
E('button','','Fechar').onpointerup=function(){b.remove()}
})()
