const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), ts=require('typescript');
require.extensions['.ts']=(mod,path)=>mod._compile(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,path);
process.env.KRITIC_ACADEMIC_PACKS ||= JSON.stringify({MAT111:{topics:'quadratics',task:'Synthetic fixture 7x + 12',hint:'hint',check:'check',historical:'Synthetic historical scope'},BIO111:{topics:'osmosis',task:'membrane fixture',hint:'hint',check:'check'}});
const {learningContext}=require('../lib/kritic-learning.ts');
const {validateKriticInput}=require('../lib/kritic-validation.ts');
const {generateKriticReply}=require('../lib/kritic-provider.ts');
const history=[{role:'user',content:'my friend is struggling with mat111'},{role:'assistant',content:'Which factor pair adds to −7 and multiplies to 12?'}];
for(const prompt of ['my friend is struggling with mat111','help me pass','idk','explain question two','give me another one','make it harder','my exam is tomorrow','i got 32%','what should i revise?','write my assignment','mark my assignment','why did i lose marks?','2 and 3']){
 test('Accept conversational input: '+prompt,()=>{
   const input=validateKriticInput({promptText:prompt,history});
   const c=learningContext(input.promptText,input.history,'University of Botswana');
   assert.equal(c.code,'MAT111');assert.ok(c.institutional);assert.match(c.context,/7x \+ 12/);
 });
}
test('Explicit course and institutional scope',()=>{
 assert.equal(learningContext('CHEM 101 equilibrium',history,'UB').code,'CHE101');
 assert.equal(learningContext('ICT222',history,'UB').hasPack,false);
 assert.equal(learningContext('MAT111',[],'Botswana Accountancy College').institutional,false);
 assert.equal(learningContext('MAT111 or CHE101?',[],'UB').code,undefined);
 assert.match(learningContext('explain osmosis',[],'UB').context,/membrane/);
});
for(const result of ['429','503','timeout','truncated','empty','budget']){
 test('Final turn retains original prompt and attachment after '+result,async()=>{
 const seen=[], reserved=[]; const contents=[{role:'user',parts:[{text:'Synthetic question'},{inlineData:{mimeType:'image/png',data:'fixture'}}]}];
 const output=await generateKriticReply({apiKey:'test',primaryModel:'gemini-3.8-flash',finalTrial:true,
 contents,systemInstruction:'Final turn: consolidate learning',reserveAttempt:async m=>{reserved.push(m);return !(result==='budget'&&m.includes('hydrogen'));},
 fetcher:async(url,opts)=>{seen.push(url);const body=JSON.parse(opts.body);assert.deepEqual(body.contents,contents);assert.match(body.systemInstruction.parts[0].text,/consolidate/);
 if(url.includes('hydrogen')){assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,'low');if(result==='timeout')throw Error('Timeout');
 if(/^\d/.test(result))return {ok:false,status:Number(result)};
 return {ok:true,json:async()=>({candidates:[{finishReason:result==='truncated'?'MAX_TOKENS':'STOP',content:{parts:[]}}]})};}
 return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'MAT1'},{text:'11 practice'}]}}]})};}});
 assert.equal(output.reply,'MAT111 practice');assert.equal(output.model,'gemini-3.8-flash');assert.equal(reserved.filter(x=>x.includes('hydrogen')).length,1);
 });
}
test('Ordinary requests ignore Hydrogen supplied as a model override',async()=>{
 const output=await generateKriticReply({apiKey:'test',primaryModel:'gemini-4-hydrogen',fallbackModels:['gemini-4-hydrogen'],contents:[],systemInstruction:'test',fetcher:async url=>{assert.ok(!url.includes('hydrogen'));return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'OK'}]}}]})};}});
 assert.ok(!output.model.includes('hydrogen'));
});

test('Recognises saved UB display name without assigning other universities to UB',()=>{
 assert.equal(learningContext('MATH111',[],'UB (University of Botswana)').institutional,true);
 assert.equal(learningContext('MATH111',[],'Unknown').institutional,false);
});
