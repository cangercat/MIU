// Original geometric test landscape. The ID is fictional.
export function landscape(canvas,night=false,game=false) {
  const x=canvas.getContext('2d');
  x.save();x.scale(canvas.width/1600,canvas.height/900);
  const sky=x.createLinearGradient(0,0,0,760);
  (night?['#1d2873','#784eca','#ff958a']:['#2a6cd3','#7bcbf4','#ffdfb5']).forEach((v,i)=>sky.addColorStop(i/2,v));
  x.fillStyle=sky;x.fillRect(0,0,1600,900);
  function dot(px,py,r,c){x.beginPath();x.arc(px,py,r,0,Math.PI*2);x.fillStyle=c;x.fill()}
  function polygon(points,c){
    x.beginPath();points.forEach(([a,b])=>x.lineTo(a,b)); x.closePath();x.fillStyle=c;x.fill();
  }
  dot(night?450:1110,night?342:311,night?151:114,night?'#ffe3c2':'#fff4ce');
  if(night)for(let j=0;j<120;j++)dot((j*1597.133+j*j*61)%1600,((j*76.1)**2)%441,1+j%4,'#ffffffbd');
  else for(let [a,b] of [[90,275],[820,142],[1280,369],[574,352]]){
    polygon([[a,b],[a+260,b-11],[a+400,b],[a+218,b+12]],'#fff8e4bc');
    polygon([[a+97,b-29],[a+175,b-40],[a+256,b-28]],'#ffffff88');
  }
  polygon([[0,500],[220,376],[450,511],[782,300],[913,437],[1030,460],[1410,310],[1600,352],[1600,900],[0,900]],night?'#7660a5':'#7ab6d8');
  polygon([[536,457],[782,300],[890,414],[786,376],[765,400],[735,357]],'#ffffff98');
  polygon([[0,356],[244,489],[388,462],[674,586],[815,515],[1120,608],[1325,477],[1600,410],[1600,900],[0,900]],night?'#483e87':'#397ea5');
  x.fillStyle=night?'#af7bb1':'#79cace';x.fillRect(0,616,1600,284);
  for(let i=0;i<19;i++)polygon([[368+i*819%632,631+i*13],[506+i*819%632,631+i*13],[430+i*819%632,636+i*13]],'#ffffff60');
  const fg=night?'#231f57':'#15485d';
  polygon([[0,569],[260,599],[487,771],[849,900],[0,900]],fg);
  polygon([[1003,900],[1232,718],[1600,566],[1600,900]],fg);
  for(let i=0;i<11;i++){
    const a=i<6?i*75:1190+(i-6)*117,b=i<6?630+i*35:800-(i-6)*36,h=98+(i*53)%160;
    for(let n=0;n<3;n++)polygon([[a,b-h-n*31],[a-h*.26+n*5,b-n*49],[a+h*.26-n*5,b-n*49]],fg);
  }
  if(game){
    dot(105,108,75,'#ffffffd7');dot(105,108,69,'#234f72');dot(105,108,57,'#518895');
    polygon([[105,67],[89,131],[106,119],[121,131]],'#fff');
    for(let j=0;j<4;j++){
      const a=1540-j*61;polygon([[a-20,64],[a,44],[a+20,64],[a,84]],'#fffded');
    }
    x.fillStyle='#fff';x.font='bold 23px Arial, sans-serif';x.textAlign='right';x.fillText('UID: 800123456',1575,876);
  }
  x.restore();
}
