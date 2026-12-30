// MOV/MP4 の最初の AAC トラックだけを読み、WebCodecs で PCM にする
const four=(v,o)=>String.fromCharCode(v.getUint8(o),v.getUint8(o+1),v.getUint8(o+2),v.getUint8(o+3));
const view=async(f,a,n)=>new DataView(await f.slice(a,a+n).arrayBuffer());
function* boxes(v,o,end){while(o+8<=end){let n=v.getUint32(o),h=8;const t=four(v,o+4);if(n===1){n=Number(v.getBigUint64(o+8));h=16}else if(n===0)n=end-o;if(n<h)return;yield{t,o:o+h,end:Math.min(o+n,end)};o+=n}}
const find=(v,b,...p)=>{for(const t of p){let r=null;for(const c of boxes(v,b.o,b.end))if(c.t===t){r=c;break}if(!r)return null;b=r}return b};
async function moov(f){let o=0;while(o+8<=f.size){const v=await view(f,o,16);let n=v.getUint32(0);const t=four(v,4);if(n===1)n=Number(v.getBigUint64(8));if(n===0)n=f.size-o;if(n<8)break;if(t==='moov')return view(f,o,n);o+=n}throw Error('no moov')}
function asc(v,o,end){for(let i=o;i+8<end;i++)if(four(v,i)==='esds'){let p=i+8;const len=()=>{let n=0,b;do{b=v.getUint8(p++);n=n<<7|b&127}while(b&128);return n};while(p<end){const tag=v.getUint8(p++),n=len();if(tag===3)p+=3;else if(tag===4)p+=13;else if(tag===5)return new Uint8Array(v.buffer.slice(v.byteOffset+p,v.byteOffset+p+n));else p+=n}}return null}
export async function decode(f,onPcm){
  const v=await moov(f),root={o:8,end:v.byteLength};
  for(const trak of boxes(v,8,v.byteLength)){ if(trak.t!=='trak')continue;
    const stbl=find(v,trak,'mdia','minf','stbl'); if(!stbl)continue; const sd=find(v,stbl,'stsd'); if(four(v,sd.o+12)!=='mp4a')continue;
    const cfg=asc(v,sd.o,sd.end),rate=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000][(cfg[0]&7)<<1|cfg[1]>>7],ch=cfg[1]>>3&15;
    const z=find(v,stbl,'stsz'),fix=v.getUint32(z.o+4),count=v.getUint32(z.o+8),size=i=>fix||v.getUint32(z.o+12+4*i);
    const co=find(v,stbl,'stco'),co64=co?null:find(v,stbl,'co64'),cb=co||co64,chunks=v.getUint32(cb.o+4),off=i=>co?v.getUint32(cb.o+8+4*i):Number(v.getBigUint64(cb.o+8+8*i));
    const sc=find(v,stbl,'stsc'),runs=v.getUint32(sc.o+4);
    let err=null,read=0;
    const d=new AudioDecoder({output:a=>{onPcm(a);a.close()},error:e=>err=e});
    d.configure({codec:'mp4a.40.'+(cfg[0]>>3),sampleRate:rate,numberOfChannels:ch,description:cfg});
    let i=0,r=0;
    for(let c=0;c<chunks&&i<count;c++){while(r+1<runs&&v.getUint32(sc.o+8+12*(r+1))<=c+1)r++;
      const n=v.getUint32(sc.o+8+12*r+4);let total=0;for(let k=0;k<n;k++)total+=size(i+k);
      const data=await f.slice(off(c),off(c)+total).arrayBuffer();read+=total;let p=0;
      for(let k=0;k<n;k++,i++){d.decode(new EncodedAudioChunk({type:'key',timestamp:Math.round(i*1024e6/rate),data:new Uint8Array(data,p,size(i))}));p+=size(i)}
      while(d.decodeQueueSize>200)await new Promise(q=>d.addEventListener('dequeue',q,{once:true}));if(err)throw err}
    await d.flush();return{rate,ch,packets:count,readMB:(read/1e6).toFixed(1),fileMB:(f.size/1e6).toFixed(0)}
  } throw Error('no AAC track')}
