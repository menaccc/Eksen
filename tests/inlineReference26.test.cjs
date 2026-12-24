const assert=require('node:assert/strict'),test=require('node:test')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
function setup(){
 const d=new EventTarget(),fields={},origin={},normal={},heading={innerHTML:'Üst'}
 const form={elements:{namedItem:k=>fields[k]},querySelectorAll:()=>[]}
 for(const [k,v] of Object.entries({source:'0',label:'Düzlem 1',method:'offset',distance:10,angle:0,axis:'u',other:'',ax:0,ay:0,az:0,bx:1,by:0,bz:0,cx:0,cy:1,cz:0})){
  fields[k]={value:String(v),valueAsNumber:Number(v),parentElement:{},closest:()=>({}),querySelector:()=>null}
 }
 const controls={form,'.err':{},'[type=submit]':{},'.ref-col':{},'.ref-xyz':{},'.ref-help':{}}
 Object.assign(d,{dataset:{},open:true,querySelector:k=>controls[k],querySelectorAll:()=>[origin,normal],
  close(){if(this.open){this.open=false;this.dispatchEvent(new Event('close'))}}})
 const plane={id:4,origin:[0,0,8],normal:[0,0,1],u:[1,0,0],v:[0,1,0]}
 const original=()=>{},view={eye:[0,0,1],span:60,selectedFace:9,overlay:null,onFace:original,project:p=>p,
  camera:()=>55,restoreCamera:n=>view.restored=n,setFace:n=>view.selectedFace=n,orient(){},fit(){},invalidate(){}}
 const ctx=vm.createContext({
  view,viewName:'top',mesh:{planes:[plane]},project:{model:{sketchOnly:true}},waiting:false,selected:'stock',
  pendingSketch:{tool:'rect'},model:()=>ctx.project.model,mode:'design',getPlane:()=>null,sketchReady:()=>true,
  esc:String,labelView:()=>{},clone:structuredClone,document:{querySelector:()=>null},$:()=>heading,
  btn:()=>'',confirmBtn:()=>'',InlineTools:{open:()=>d},errorText:e=>e.message,
  setWorkingPlane:p=>{ctx.selectedPlane=p},surfaceAction:a=>ctx.action=a,
  apply:async p=>{ctx.project=p;ctx.pendingSketch=null;d.close();return true}
 })
 ctx.window=ctx
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../ui/reference.js'),'utf8'),ctx)
 ctx.Refs.command('ref-new')
 return {ctx,d,fields,origin,form,controls,view,original}
}
test('Live overlay and source picking restore the camera and previous handler on cancel',()=>{
 const {ctx,d,origin,view,original}=setup()
 assert.equal(d.allowFacePick,true)
 view.onFace(4)
 assert.match(origin.textContent,/18 mm/)
 let drawn=false
 view.overlay(new Proxy({},{get:(obj,k)=>()=>{if(k==='fill')drawn=true}}),view)
 assert.equal(drawn,true)
 d.close()
 assert.equal(view.restored,55)
 assert.equal(view.onFace,original)
 assert.equal(view.selectedFace,9)
 assert.equal(view.overlay,null)
 assert.equal(ctx.project.model.refs,undefined)
})
test('Invalid references cannot commit and a valid selection resumes the pending sketch',async()=>{
 const {ctx,form,controls,fields,view}=setup()
 fields.method.value='points';fields.cy.valueAsNumber=0
 form.oninput({target:{name:'method'}})
 assert.equal(controls['[type=submit]'].disabled,true)
 fields.method.value='offset';fields.angle.valueAsNumber=90;view.onFace(4)
 await form.onsubmit({preventDefault(){}})
 assert.equal(ctx.pendingSketch.tool,'rect')
 assert.equal(ctx.selectedPlane,ctx.project.model.refs[0].plane)
 assert.deepEqual([...ctx.selectedPlane.origin],[0,0,18])
 assert.deepEqual([...ctx.selectedPlane.normal],[0,-1,0])
 assert.equal(ctx.action,'surface-normal')
 assert.equal(view.overlay,null)
})
