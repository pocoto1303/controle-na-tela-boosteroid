(function(){
fetch('%%URL%%',{cache:'no-store'}).then(function(r){return r.text()}).then(function(t){
if(t.indexOf('__bpad')<0)throw 0;
localStorage['bpad.c2']=t;alert('Controle instalado/atualizado! Use o favorito Controle.')
}).catch(function(){alert('Nao consegui baixar do GitHub. Use o modo de colar o codigo.')})
})()
