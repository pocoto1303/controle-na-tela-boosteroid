(function(){
var W=window,D=document,c,y=[],P,x,s;
try{c=localStorage['bpad.c2']}catch(e){}
if(W.__bpad)return W.__bpad.toggle(1);
if(!c||c.indexOf('__bpad')<0)return alert('Use antes o favorito Instalar controle.');
W.__BPAD_FORCE=1;
function v(e){y.push(e.violatedDirective||e.message)}
D.addEventListener('securitypolicyviolation',v);
W.addEventListener('error',v);
try{P=trustedTypes.createPolicy('b'+Date.now(),{createScript:function(t){return t}})}catch(e){}
x=P?P.createScript(c):c;
try{s=D.createElement('script');s.textContent=x;D.documentElement.appendChild(s);s.remove()}catch(e){y.push(e.message)}
if(!W.__bpad)try{(0,eval)(x)}catch(e){y.push(e.message)}
setTimeout(function(){W.removeEventListener('error',v);W.__bpad||alert('Nao rodou: '+location.host+location.pathname+' | '+y.join(' | '))},400)
})()
