/* Zero-setup local collections, with an optional private Vercel Blob account service. */
(function(root){
  'use strict';
  const KEY='chromatique.collection.v2';
  let mode='checking';
  async function cloud(path,method='GET',body){
    const response=await fetch('/api/studio?action='+encodeURIComponent(path),{
      method,credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined
    });
    let data;try{data=await response.json();}catch{}
    if(!response.ok||data===undefined){const error=Error(data?.error||(response.status===401?'Please sign in first.':'Cloud storage is unavailable. Try again.'));error.status=response.status;throw error;}
    return data;
  }
  const ready=cloud('me').then(data=>{mode=data.mode==='cloud'?'cloud':'browser';return{mode,name:mode==='cloud'?data.name:null};}).catch(()=>{mode='browser';return{mode,name:null};});
  function getLocal(){
    try {const raw=localStorage.getItem(KEY);const result=raw?JSON.parse(raw):[];return Array.isArray(result)?result:[];}
    catch {throw Error('Unable to access your browser collection. Check your browser storage settings.');}
  }
  function setLocal(items){try{localStorage.setItem(KEY,JSON.stringify(items));}catch{throw Error('Unable to save your collection on this browser. Storage may be full or disabled.');}}
  function local(path,method,body){
    if(path==='history'&&method==='GET')return getLocal().sort((a,b)=>b.created.localeCompare(a.created));
    if(path==='history'&&method==='POST'){
      const items=getLocal(),{kind,colors}=body||{},total=Number(body?.total??100);
      if(!['mix','palette'].includes(kind)||!Array.isArray(colors)||!colors.length||colors.length>6||!colors.every(root.ChromatiqueColour.validHex)||(kind==='mix'&&colors.length!==1)||!Number.isFinite(total)||total<1||total>100000)throw Error('Invalid swatch.');
      if(items.length>=100)throw Error('Your local collection is full. Remove an item first.');
      const id=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
      const item={id,kind,title:String(body.title||'').trim().slice(0,100)||(kind==='mix'?'Paint mix':'Image palette'),colors:colors.map(c=>c.toUpperCase()),total,created:new Date().toISOString()};
      setLocal([item,...items]);return item;
    }
    if(path.startsWith('history/')&&method==='DELETE'){setLocal(getLocal().filter(i=>i.id!==path.slice(8)));return{ok:true};}
    throw Error('This deployment uses a local collection.');
  }
  async function request(path,method='GET',body){
    if(path==='mix'&&method==='POST')return root.ChromatiqueColour.mix(body.hex,body.total);
    if(path==='analyse'&&method==='POST')return root.ChromatiqueColour.analyse(body.pixels,body.count);
    const identity=await ready;
    if(path==='me')return identity;
    return mode==='cloud'?cloud(path,method,body):local(path,method,body);
  }
  root.ChromatiqueService={request,ready,get mode(){return mode;}};
})(globalThis);
