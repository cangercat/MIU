/** Keep encoded chunks as immutable blobs. Container headers can be patched
 * after the frames are written without allocating another video-sized array. */
export function blobWriter(){
  const pieces=[];
  let size=0;
  return {
    write({data,position}){
      if(!Number.isSafeInteger(position)||position<0)throw Error('WRITE_RANGE');
      if(position===size){
        pieces.push(new Blob([data]));
      }else if(position<size){
        const old=new Blob(pieces);
        pieces.length=0;
        pieces.push(old.slice(0,position),new Blob([data]),old.slice(position+data.byteLength));
      }else{
        // Muxers can reserve space for a size field, filled on finalization.
        if(position-size>1048576)throw Error('WRITE_GAP');
        pieces.push(new Blob([new Uint8Array(position-size),data]));
      }
      size=Math.max(size,position+data.byteLength);
    },
    finish(type){return new Blob(pieces,{type})}
  };
}
