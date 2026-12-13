/*! Account Radar by Autoprod v1.0.0. Sample data only: every customer, contact and figure is invented. */
(function(){
'use strict';
const AR=window.AR;
AR.seed=()=>{
  const T=AR.today(),d=n=>AR.addDays(T,n);
  const C=(id,name,industry,size,dom,contacts,last,notes,extra)=>Object.assign({id,name,industry,size,domain:dom+'.example',tenant:dom.replace(/-/g,'')+'.onmicrosoft.example',tenantId:'00000000-0000-4000-8000-'+String(id.slice(1)*7000+size).padStart(12,'0'),
    contacts:contacts.map((x,i)=>({id:id+'c'+i,name:x[0],role:x[1],email:x[0].toLowerCase().replace(/[^a-z]+/g,'.')+'@'+dom+'.example',phone:'0917 555 '+String(1000+size*3+i*7).slice(0,4)})),
    lastContact:d(last),notes,activity:[]},extra||{});
  const customers=[
    C('c1','Pasig Harbour Logistics (sample)','Transport and logistics',85,'pasig-harbour-logistics',[['Dana Villaflor','Operations Manager'],['Ravi Mendoza','IT Coordinator']],-41,'Depot staff use shared mailboxes. Interested in better device control.',{devices:{total:70,win10:0,avgAge:3}}),
    C('c2','Cebu Bay Dental Group (sample)','Healthcare (dental)',40,'cebu-bay-dental',[['Priya Lacson','Practice Manager'],['Tomas Aldecoa','Owner-dentist']],-6,'Five clinics. Patient records are the main compliance worry.',{copilotReady:{data:true,licences:true,adoption:false,sponsor:true}}),
    C('c3','Makati Legal Partners (sample)','Legal services',28,'makati-legal-partners',[['Marcus Halili','Managing Partner']],-19,'Partners keen on email security after a phishing scare.'),
    C('c4','Laguna Precision Engineering (sample)','Engineering and manufacturing',210,'laguna-precision-eng',[['Helen Costales','IT Manager'],['Jarrah Quizon','Finance Lead']],-9,'Large E3 base, only about 70% of seats in use. Azure workloads for CAD rendering.',{copilotReady:{data:true,licences:true,adoption:false,sponsor:true},review:{next:d(6),cadence:90,last:d(-84)},devices:{total:180,win10:0,avgAge:2.5}}),
    C('c5','Batangas Fresh Produce (sample)','Food and agriculture',120,'batangas-fresh',[['Nikhil Sandoval','General Manager'],['Bree Tañada','Office Admin']],-3,'Warehouse staff on Basic. Office team asking for desktop apps.',{devices:{total:30,win10:4,avgAge:3}}),
    C('c6','Ortigas Accounting and Tax (sample)','Financial services',55,'ortigas-accounting',[['Olivia Brandt','Director']],-33,'Busy through to the end of the tax season. Handles client tax data.'),
    C('c7','Davao Little Scholars Learning Centre (sample)','Education (early learning)',70,'davao-little-scholars',[['Sam Redondo','Centre Director']],-52,'Tight budget, centres share tablets. Payments have been late twice.',{creditRisk:true}),
    C('c8','Iloilo Builders Corp (sample)','Construction',150,'iloilo-builders',[['Alan Pretorio','Operations Director'],['Mei-Lin Carandang','IT Support']],-14,'Site teams on mobile. Azure used for project files and backups.',{devices:{total:60,win10:22,avgAge:4.5}}),
    C('c9','Bulacan Rural Bank (sample)','Banking',420,'bulacan-rural-bank',[['Gloria Mercado','Head of IT'],['Ferdie Navarro','Procurement Officer']],-12,'Enterprise Agreement anniversary coming up. Security audit findings to close.',{review:{next:d(3),cadence:90,last:d(-87)},devices:{total:380,win10:60,avgAge:4.2}}),
    C('c10','Taguig City Municipal Office (sample)','Government',260,'taguig-municipal-office',[['Engr. Lito Sarmiento','MIS Chief']],-27,'Purchases through public procurement. Needs a PO and tender documents.',{tender:{ref:'PR-2027-014',deadline:d(28)},devices:{total:240,win10:90,avgAge:5.4}}),
    C('c12','Antipolo Dental Clinics (sample)','Healthcare (dental)',32,'antipolo-dental',[['Dr. Ines Magsaysay','Owner']],-12,'New logo won this month. Onboarding in progress.'),
    C('c13','Marikina Credit Cooperative (sample)','Financial services',90,'marikina-credit-coop',[['Rey Cabrera','General Manager']],-8,'Prospect. Currently on a mix of old Office licences.'),
    C('c11','Quezon Polytechnic College (sample)','Education (college)',340,'quezon-polytechnic',[['Dr. Amparo Villegas','VP Administration']],-20,'School agreement; students and faculty licences. Budget cycle starts in January.',{devices:{total:120,win10:35,avgAge:5.2}})
  ];
  const subs=[];let n=0;const P=sku=>AR.PRICES().find(p=>p.sku===sku);
  const S=(cid,sku,qty,asg,term,endOff,o)=>{o=o||{};const k=P(sku);const end=o.startOff!=null?AR.addMonths(d(o.startOff),AR.termMonths(term)):d(endOff);
    subs.push({id:'s'+(++n),custId:cid,offer:k.name,sku,vendor:k.vendor,family:k.family,qty,assigned:asg,term,billing:term==='P1M'?'Monthly':'Monthly',start:AR.addMonths(end,-AR.termMonths(term)),end,status:'Active',unit:null,agreement:o.agr||k.agr,autoRenew:true});};
  S('c1','M365-BS',62,48,'P1Y',24);S('c1','M365-BB',20,11,'P1M',9);S('c1','AZ-PAYG',180000,null,'P1M',17);
  S('c2','M365-BP',38,37,'P1Y',71);S('c2','M365-CPL',5,2,'P1Y',0,{startOff:-5});
  S('c3','M365-BS',28,27,'P1Y',46);
  S('c4','M365-E3',180,131,'P3Y',212);S('c4','AZ-RI-3Y',12,null,'P3Y',420);S('c4','AZ-RI-1Y',8,null,'P1Y',58);S('c4','ACAD',14,null,'P1Y',40);
  S('c5','M365-BB',90,60,'P1Y',12);S('c5','M365-BS',15,15,'P1Y',0,{startOff:-2});
  S('c6','M365-E3',55,52,'P1Y',33);S('c6','ADOBE-ACR',20,17,'P1Y',16);
  S('c7','M365-BB',70,44,'P1Y',88);
  S('c8','M365-BP',120,101,'P1Y',160);S('c8','AZ-PAYG',240000,null,'P1M',25);
  S('c9','M365-E3',400,361,'P3Y',95,{agr:'ea'});S('c9','SVC-SOC',400,null,'P1Y',50);S('c9','CP-HARM',400,null,'P1Y',120);
  S('c10','M365-E3',250,190,'P3Y',300,{agr:'ea'});S('c10','SVC-DR',6,null,'P1Y',75);
  S('c11','M365-BS',300,210,'P1Y',130);S('c12','M365-BS',25,20,'P1Y',0,{startOff:-12});
  const quotes=[
    {id:'q1',ref:'Q-2026-0001',custId:'c5',date:d(-10),valid:d(20),months:12,status:'Sent',notes:'Upgrade office staff from Basic to Standard.',lines:[{sku:'M365-BS',desc:'Microsoft 365 Business Standard',qty:30,cost:690,sell:780,months:12},{sku:'SVC-ONB',desc:'Onboarding and migration (hourly)',qty:6,cost:2000,sell:3200,months:1}]},
    {id:'q2',ref:'Q-2026-0002',custId:'c3',date:d(-2),valid:d(28),months:12,status:'Licensing review',notes:'Renewal with Premium option.',lines:[{sku:'M365-BP',desc:'Microsoft 365 Business Premium',qty:28,cost:1230,sell:1380,months:12}]}
  ];
  const O=(id,custId,name,stage,value,close,kind,quoteId,notes)=>({id,custId,name,stage,value,close,kind,quoteId:quoteId||'',notes:notes||''});
  const opps=[
    O('o1','c5','Upgrade office staff Basic to Standard','Quoted',300000,d(18),'growth','q1','Waiting on GM sign-off.'),
    O('o2','c4','Copilot pilot (45 seats)','Qualified',961200,d(35),'growth','','Workshop to be booked.'),
    O('o3','c1','Defender and Entra P1 for 82 users','Lead',629760,d(60),'growth'),
    O('o4','c3','Renewal with Premium option','Quoted',463680,d(40),'growth','q2'),
    O('o5','c2','Copilot starter (5 seats)','Won',106800,d(-5),'growth','','Started this week.'),
    O('o6','c6','Intune rollout','Won',336600,d(-30),'growth'),
    O('o7','c8','Azure reservation for file servers','Lost',424800,d(-20),'growth','','Customer stayed on pay-as-you-go.'),
    O('o8','c7','Basic to Standard for admin staff','Lost',60480,d(-45),'growth','','Budget.'),
    O('o9','c8','Managed services add-on','Lead',1710000,d(75),'growth'),
    O('o10','c10','Municipal office EA renewal and tender','Qualified',6450000,d(45),'growth','','PO needed before the anniversary.'),
    O('o11','c9','Move EA seats to CSP at anniversary','Lead',1800000,d(80),'growth'),
    O('o12','c11','Antipolo Dental Clinics (sample): new logo','Won',840000,d(-12),'new'),
    O('o13','c11','Marikina Credit Cooperative (sample): new logo','Lead',1200000,d(55),'new')
  ];
  opps[11].custId='c12';opps[11].name='New logo: Antipolo Dental Clinics';opps[12].custId='c13';opps[12].name='New logo: Marikina Credit Cooperative';
  const actions=[
    {id:'t1',custId:'c1',text:'Send Business Standard upgrade pricing for depot admins',owner:'Mel',due:d(-3),done:false,source:'Meeting notes'},
    {id:'t2',custId:'c6',text:'Confirm E3 seat count before renewal',owner:'Mel',due:d(-1),done:false,source:'Meeting notes'},
    {id:'t3',custId:'c4',text:'Book Copilot workshop with Helen',owner:'Mel',due:d(4),done:false,source:'Meeting notes'},
    {id:'t4',custId:'c3',text:'Send renewal quote with Premium option',owner:'Mel',due:d(2),done:false,source:'Quote'},
    {id:'t5',custId:'c2',text:'Check Copilot adoption after first week',owner:'Mel',due:d(9),done:false,source:'Meeting notes'},
    {id:'t6',custId:'c5',text:'Follow up on upgrade quote with Nikhil',owner:'Mel',due:d(3),done:false,source:'Quote'},
    {id:'t7',custId:'c2',text:'Send Copilot licence agreement',owner:'Mel',due:d(-8),done:true,source:'Meeting notes'}
  ];
  const act=(cid,off,type,text)=>customers.find(c=>c.id===cid).activity.push({id:AR.uid('a'),date:d(off),type,text});
  act('c1',-41,'call','Quarterly check-in. Discussed device control and shared mailboxes.');act('c1',-90,'email','Sent renewal summary.');
  act('c2',-6,'meeting','Copilot starter kickoff on site.');act('c2',-35,'call','Discussed patient data and conditional access.');
  act('c3',-19,'email','Sent phishing-awareness one-pager.');
  act('c4',-9,'meeting','Reviewed E3 usage. About 49 unassigned seats.');act('c4',-60,'call','Azure reservation check-in.');
  act('c5',-3,'call','Discussed Basic to Standard for the office team.');act('c5',-10,'email','Sent quote Q-2026-0001.');
  act('c6',-33,'call','Brief catch-up before the tax season.');act('c7',-52,'email','Sent invoice query response.');act('c8',-14,'call','Azure spend review.');
  act('c9',-12,'meeting','Walked through the EA anniversary options.');act('c10',-27,'call','Asked for the PR and tender requirements.');act('c11',-20,'meeting','Budget planning for the new school year.');
  const notes=[{id:'n1',custId:'c4',date:d(-9),text:'Met Helen. Agreed to look at Copilot for engineering leads.\nAction: Book Copilot workshop with Helen by Friday\nHelen concerned about unused E3 seats.',summary:['Met Helen to review the E3 estate.','Agreed to explore Copilot for engineering leads.','Concern raised about unused E3 seats.'],actionIds:['t3']}];
  const snap={},m0=T.slice(0,7),base={};customers.forEach(c=>{base[c.id]=0;});subs.forEach(s=>{base[s.custId]+=s.qty*P(s.sku).sell;});
  for(let k=1;k<=11;k++){const key=AR.addMonths(m0+'-01',-k).slice(0,7);snap[key]={};customers.forEach((c,i)=>{const f=1-0.017*k+(((k*7+i*13)%9)-4)/300;snap[key][c.id]=AR.round2(base[c.id]*Math.max(0.6,f));});}
  return{v:1,created:Date.now(),updated:Date.now(),lastImport:null,importLog:[],mappings:{},sample:true,settings:AR.defaults(),prices:AR.PRICES(),customers,subs,quotes,opps,actions,notes,dismissed:[],snap,seq:{quote:2}};
};
})();
