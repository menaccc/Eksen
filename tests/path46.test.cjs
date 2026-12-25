// node tests/test_path46.js [optional paths to actual Eksen output]
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
const Paths46=require(fs.existsSync(path.join(__dirname,'path46.js'))?'./path46.js':'../ui/path46.js')
const {parse,draw,legend}=Paths46
function near(x,expected) {assert.ok(Math.abs(x-expected)<1e-4, x+' ≠ '+expected)}
const commands=[
 ';TYPE:Custom','M83','G1 X200 Y255 E20',';LAYER:0','G0 X210 Y245 E2',
 ';LAYER_CHANGE',';Z:0.2',';HEIGHT:0.2','G92 E0','G1 E-.8 F1800',
 'G0 X10 Y20 Z.6','G1 Z.2','G1 E.8 F1800',';TYPE:Inner wall',';WIDTH:0.5',
 'G1 X30 E.48672','G1 Y26 E.3422',';TYPE:Outer wall','G1 X10 E.48672',
 'G1 Y20 E.34076 ; not E4','G1 X9 E-.8',';TYPE:Bottom surface','G0 X11 Y21',
 'G1 X29 Y25 E.4',';LAYER_CHANGE',';Z:0.4','G0 X10 Y20 Z.8','G1 Z.4',
 ';TYPE:Support interface','G2 X20 Y20 I5 J0 E.3',';TYPE:Sparse infill',
 'G3 X10 Y20 I-5 E.3',';TYPE:Brim','G1 X11 E.01',';TYPE:Custom','G1 X255 Y255 E20'
].join('\r\n')
const cc=parse(Buffer.from(commands))
assert.equal(cc.length,2)
assert.deepEqual(cc.bounds,[10,20,30,26])
assert.deepEqual(cc.map(l=>[l.z,l.count]),[[.2,5],[.4,3]])
assert.deepEqual([...cc[0].paths.slice(0,6)],[1,.5,10,20,30,20])
assert.equal(cc[0].paths[12],0)
assert.equal(cc[0].paths[24],3)
assert.equal(cc[1].paths[0],legend.length+4)
assert.equal(cc[1].paths[8],2*legend.length+2)
assert.equal(cc[1].paths[16],5)
const bbl=commands.replaceAll(';TYPE:', '; FEATURE: ').replaceAll(';LAYER_CHANGE','; CHANGE_LAYER')
 .replaceAll(';Z:', '; Z_HEIGHT: ').replaceAll(';WIDTH:', '; LINE_WIDTH: ')
assert.deepEqual(parse(new TextEncoder().encode(bbl).buffer),cc)
assert.deepEqual(parse(';'+'x'.repeat(512*1024-50)+'\n'+bbl),cc)
assert.equal(parse('G1 X1 E10\nG2 I1 J0 E2').length,0)
const abs=parse([
 'G90','M82','G92 E1','; CHANGE_LAYER','; FEATURE: Outer wall','G1 Z.16 X10 Y10',
 'G1 X20 E2','G1 X21 E1','G0 X22','G92 E0','G1 Y13 E.2',
 'G91','M83','G1 X-2 Y2 E.03','G1 X-2 E.03','G90','G1 X20 E.03',
 '; EXECUTABLE_BLOCK_END','G1 X250 E20'
].join('\n'))
assert.equal(abs[0].count,5)
assert.equal(abs[0].z,.16)
assert.deepEqual(abs.bounds,[10,10,22,15])
assert.deepEqual([...abs[0].paths.slice(-4)],[18,15,20,15])
function circle(command) {
 return parse('M83\n;LAYER_CHANGE\n;Z:.3\nG1 X5 Y5\n;TYPE:Outer wall\n'+command)
}
assert.deepEqual(circle('G2 I3 J4 E.4').bounds,[3,4,13,14])
assert.deepEqual(circle('G3 X15 Y5 R5 E.1').bounds,[5,0,15,5])
assert.deepEqual(circle('G2 X15 Y5 R5 E.1').bounds,[5,5,15,10])
assert.deepEqual(circle('G3 X15 Y5 R1 E.1').bounds,[5,5,15,5])
near(circle('G2 X11 Y5 R-5 E.1').bounds[3],14)
let arcs=[],strokes=0,depth=0
const noop=()=>{}
const ctx={
 save(){depth++},restore(){depth--},stroke(){strokes++},arc(...args){arcs.push(args)},
 beginPath:noop,fillRect:noop,setTransform:noop,moveTo:noop,lineTo:noop,
 translate:noop,scale:noop,fillText:noop
}
const canvas={clientWidth:780,clientHeight:480,getContext:()=>ctx}
draw(canvas,cc,1,{zoom:2,panX:10,panY:-5})
assert.equal(canvas.width,780)
assert.equal(canvas.height,480)
assert.ok(strokes>=3)
assert.equal(arcs.length,2)
assert.deepEqual(arcs[0].slice(0,3),[15,20,5])
assert.equal(arcs[0][5],true)
assert.equal(arcs[1][5],false)
draw(canvas,[],0)
assert.equal(depth,0)
assert.deepEqual(cc.map(l=>l.support),[false,true])
arcs=[];strokes=0
draw(canvas,cc,1,{supportOnly:true,grid:false,scaleBar:false})
assert.equal(arcs.length,1)
assert.equal(strokes,1)
assert.equal(arcs[0][5],true)
draw(canvas,cc,0,{supportOnly:true,grid:false,scaleBar:false})
assert.equal(strokes,1)
assert.equal(depth,0)
for(const file of process.argv.slice(2)){
 const data=fs.readFileSync(file)
 const layers=parse(data)
 const expected=Number(/total layer number:\s*(\d+)/.exec(data.subarray(0,1024).toString())[1])
 assert.equal(layers.length,expected)
 assert.ok(layers.bounds.every(Number.isFinite))
 assert.ok(layers.every((l,i)=>l.count>0 && l.z>0 && (!i||l.z>layers[i-1].z)))
 for(let i=0;i<layers.length;i++) draw(canvas,layers,i)
 assert.equal(depth,0)
 console.log(path.basename(path.dirname(file)),layers.length,'layers,',layers.reduce((n,l)=>n+l.count,0),'extrusions')
}
console.log('Paths46 OK')
