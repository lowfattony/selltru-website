(()=>{
'use strict';
const $=id=>document.getElementById(id);
const controls=Array.from($('builder').querySelectorAll('input,select,textarea'));
const plans={
 profit:{
  decision:'Approve a capped test to move ad dollars from low-margin search terms to products with room to grow.',
  measure:'Track contribution after ads by product, with total sales and stock coverage as guardrails.',
  scope:'Review search terms, campaign structure and product margins. Test budget shifts on one agreed product family and report weekly.',
  start:'Match search terms to product margins and inventory. Agree on a minimum contribution per order before changing bids.',
  middle:'Reduce spend on terms below the agreed threshold. Test a limited shift toward higher-margin products with stock available.',
  end:'Compare contribution and total sales against the baseline. Reverse weak shifts and agree on the next budget split.',
  proof:'profit'
 },
 launch:{
  decision:'Approve a limited Walmart launch for products with reliable fulfillment, competitive prices and enough margin to advertise.',
  measure:'Measure contribution per shipped order, available inventory and conversion on the pilot items.',
  scope:'Select a pilot product family, check item setup and fulfillment readiness, then launch sponsored search once offers are eligible.',
  start:'Verify seller access, item identifiers and shipping costs. Confirm a launch list with minimum margin and stock levels.',
  middle:'Publish approved item updates. Check live prices and availability, then test sponsored search on eligible products.',
  end:'Review profit after fees and advertising. Recommend which items to reorder, expand or pause.',
  proof:'launch'
 },
 transition:{
  decision:'Approve a phased agency handoff while protecting live campaigns and keeping account ownership with your team.',
  measure:'Track sales, spend and listing availability against the final month under the outgoing team.',
  scope:'Map access, record open issues, preserve current settings and take over campaign management for an agreed product family.',
  start:'Document permissions, spend limits and upcoming promotions. Set a transfer date and name one owner for each account.',
  middle:'Confirm the transfer and reconcile daily spend. Run one controlled campaign test after performance stabilizes.',
  end:'Compare results with the pre-transfer period, log open risks and agree on the next quarter’s priorities.',
  proof:'peak'
 }
};
const proof={
 profit:['Amazon · 30 days','+18%','Sales rose 18% as advertising cost of sales fell from 49% to 43%. The team separated match types and cut spend on terms without orders.','acos-reduction'],
 launch:['Walmart · 8 months','$150K','Monthly sales grew from $1K to $150K. The launch combined Walmart Fulfillment Services, item page improvements and a phased rollout of ads.','walmart-scale'],
 peak:['Amazon · 30 days','$617K','A seasonal campaign generated $617K in sales, up 39% year over year. The team organized campaigns by product and revised listing copy.','amazon-peak']
};
function defaults(){
 const now=new Date();
 return {...plans.profit,date:new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10),
  company:'',priority:'profit',market:'Amazon & Walmart',fee:'',amazon:'',walmart:'',sample:false,
  contact:'contact@selltru.com',
  limits:'Limited to agreed US accounts and products. Photography, inventory purchases and logistics execution are outside scope.',
  agency:'Own the weekly review. Use AI to flag shifts in spend and demand, then have a strategist verify margins and recommend changes.',
  client:'Name an approver, grant role-based access and provide current costs, inventory and promotion dates.',
  approval:'SellTru can adjust bids within approved limits. New products, price changes and higher budgets require written approval.',
  next:'Reply with the name of your approver and two times for a scope review. We’ll confirm terms in writing before kickoff.'
 };
}
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const format=n=>Number.isFinite(n)?money.format(n):'TBD';
const read=()=>Object.fromEntries(controls.map(el=>[el.id,el.type==='checkbox'?el.checked:el.value]));
const show=msg=>$('message').textContent=msg;
function render(){
 const data=read();
 $('amazon').disabled=data.market==='Walmart';
 $('walmart').disabled=data.market==='Amazon';
 const cost=id=>$(id).disabled?0:$(id).validity.valid?Number(data[id]):NaN;
 const fee=cost('fee'),media=cost('amazon')+cost('walmart');
 const summary={...data,company:data.company.trim()||'Your client',date:$('date').validity.valid?new Date(data.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'',fee:format(fee),media:format(media)};
 document.querySelectorAll('[data-text]').forEach(el=>el.textContent=summary[el.dataset.text]);
 document.querySelectorAll('.flag').forEach(el=>el.textContent=data.sample?'Fictional proposal':'');
 $('amounts').replaceChildren();
 function row(label,n){
  const line=$('amounts').insertRow();
  for(const value of [label,format(n),format(n*3)])line.insertCell().textContent=value;
 }
 row('SellTru fee',fee);
 if(!$('amazon').disabled)row('Amazon ads',cost('amazon'));
 if(!$('walmart').disabled)row('Walmart ads',cost('walmart'));
 row('Combined ceiling',fee+media);
 $('evidence').hidden=data.proof==='none';
 if(!$('evidence').hidden){
  const [label,stat,story,anchor]=proof[data.proof];
  $('caseMarket').textContent=label;
  $('stat').textContent=stat;
  $('story').textContent=story;
  $('caseLink').href='https://selltru.com/case-studies#'+anchor;
 }
}
function load(data,msg){
 for(const el of controls){
  if(el.type==='checkbox')el.checked=data[el.id];
  else el.value=data[el.id];
 }
 render();
 show(msg);
 view(false);
}
function view(active){
 document.body.classList.toggle('view',active);
 window.scrollTo(0,0);
 document.querySelector('aside').scrollTop=0;
}
window.prefillProposal=({company='',priority='',marketplace='',proposal='' }={})=>{
 const key=/transition|switch|handoff/i.test(priority)?'transition':/launch|expand|walmart/i.test(priority)?'launch':'profit';
 const market=/walmart/i.test(marketplace)&&!/amazon/i.test(marketplace)?'Walmart':/amazon/i.test(marketplace)&&!/walmart/i.test(marketplace)?'Amazon':defaults().market;
 const amount=Number(String(proposal).replace(/[$,]/g,''));
 load({...defaults(),...plans[key],company:String(company).slice(0,54),priority:key,market,fee:Number.isInteger(amount)&&amount>0&&amount<=999999?String(amount):'',proof:market==='Walmart'?'launch':plans[key].proof},
 'Check the proposed monthly fee and scope. Enter each media limit before printing.');
 return true;
};
$('builder').addEventListener('input',()=>{render();show('');});
$('builder').onsubmit=e=>e.preventDefault();
$('preview').onclick=()=>view(true);
$('edit').onclick=()=>view(false);
$('apply').onclick=()=>{
 if(!confirm('Replace the decision, success measure, included work, milestones and case study?'))return;
 const key=$('priority').value;
 const market=key==='launch'&&$('market').value==='Amazon'?'Amazon & Walmart':$('market').value;
 load({...read(),...plans[key],market,proof:market==='Walmart'?'launch':plans[key].proof},'Plan applied. Check the selected marketplaces and limits.');
};
$('new').onclick=()=>{if(confirm('Start over? Unsaved edits will be lost.'))window.prefillProposal({});};
$('save').onclick=()=>{
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,data:read()})],{type:'application/json'}));
 link.download='SellTru-proposal-draft.json';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 show('Keep the draft private. Use Print / Save PDF to prepare a client copy.');
};
$('open').onclick=()=>$('file').click();
$('file').onchange=async()=>{
 const file=$('file').files[0];
 if(!file)return;
 $('file').value='';
 try{
  if(file.size>50000)throw Error();
  const {version,data}=JSON.parse(await file.text());
  if(version!==1||typeof data.sample!=='boolean')throw Error();
  for(const el of controls){
   if(el.type==='checkbox')continue;
   const value=data[el.id],test=el.cloneNode(true);
   test.value=value;
   if(typeof value!=='string'||value!==test.value||value.length>(el.maxLength>0?el.maxLength:32))throw Error();
  }
  if(confirm('Replace the current proposal with this draft?'))load(data,'Draft opened.');
 }catch{show('Choose a valid SellTru proposal draft. Current edits were kept.');}
};
$('print').onclick=()=>{
 const missing=controls.find(el=>!el.disabled&&(!el.validity.valid||(el.required&&!el.value.trim())));
 if(missing){
  view(false);
  missing.closest('details').open=true;
  missing.focus();
  missing.scrollIntoView({block:'center'});
  show('Complete the highlighted field before printing.');
  missing.reportValidity();
  return;
 }
 window.print();
};
load({...defaults(),company:'Example Supply Co.',fee:'5000',amazon:'18000',walmart:'6000',sample:true},'Fictional example. Choose New to clear example pricing.');
})();
