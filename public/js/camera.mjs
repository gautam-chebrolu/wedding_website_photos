export const CAMERA_RATIO=4/5;
export function portraitBounds(width,height){const w=Math.min(width,height*CAMERA_RATIO),h=w/CAMERA_RATIO;return {x:(width-w)/2,y:(height-h)/2,width:w,height:h};}
export function createCamera({video,getMedia=constraints=>navigator.mediaDevices.getUserMedia(constraints),onState=()=>{}}){
  let stream=null,facing='environment',generation=0,torch=false;
  function stop(){generation++;if(stream)for(const track of stream.getTracks())track.stop();stream=null;video.srcObject=null;torch=false;onState({active:false});}
  async function start(nextFacing=facing){
    stop();facing=nextFacing;const current=generation;
    const result=await getMedia({video:{facingMode:{ideal:facing},width:{ideal:2048},height:{ideal:2560},aspectRatio:{ideal:CAMERA_RATIO}},audio:false});
    if(current!==generation){for(const track of result.getTracks())track.stop();return false;}
    stream=result;video.srcObject=stream;await video.play();const track=stream.getVideoTracks()[0],capabilities=track.getCapabilities?.()||{};
    if(current!==generation)return false;track.addEventListener?.('ended',()=>{if(stream===result)stop();},{once:true});onState({active:true,facing,torchSupported:!!capabilities.torch});return true;
  }
  return {start,stop,get active(){return !!stream;},async flip(){return start(facing==='environment'?'user':'environment');},
    async toggleTorch(){const track=stream?.getVideoTracks()[0];if(!track?.getCapabilities?.().torch)return false;torch=!torch;await track.applyConstraints({advanced:[{torch}]});return torch;},
    async capture(){
      if(!stream||!video.videoWidth)throw new Error('Wait for the camera to focus, then try again.');
      // Use the same centered portrait crop shown by the viewfinder, even when
      // a camera delivers a landscape stream. Native still capture can differ.
      const bounds=portraitBounds(video.videoWidth,video.videoHeight),canvas=document.createElement('canvas');canvas.width=Math.round(bounds.width);canvas.height=Math.round(bounds.height);canvas.getContext('2d').drawImage(video,bounds.x,bounds.y,bounds.width,bounds.height,0,0,canvas.width,canvas.height);
      return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not capture this photo. Try the phone camera instead.')),'image/jpeg',.95));
    }
  };
}
