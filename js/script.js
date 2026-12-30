// Nom unique : toutes les applis du même compte GitHub Pages partagent la même mémoire.
const NOM_APPLI = 'bague-fraise-inclusion';

// --- Liste de départ (à modifier ici) ---
const DEPART = {
  bagues: [
    {ext:'10', int:'8'},  {ext:'12', int:'10'}, {ext:'14', int:'12'}, {ext:'16', int:'14'},
    {ext:'18', int:'16'}, {ext:'20', int:'18'}, {ext:'24', int:'22'}, {ext:'30', int:'28'},
    {ext:'40', int:'28'}, {ext:'50', int:'28'}, {ext:'60', int:'28'},
  ],
  fraises: [{d:'8'}, {d:'10'}, {d:'12'}, {d:'14'}, {d:'16'}, {d:'19'}],
};
// Écart accepté entre la pièce et son logement, par côté (mm)
const TOLERANCE = 0.01;

// --- Outils ---
const el = id => document.getElementById(id);
const CLE_OUTILS = NOM_APPLI+'-outils';
const CLE_GABARIT = NOM_APPLI+'-gabarit';
const CLE_ANCIENNE = 'fraiseBagueData_v1'; // première version de l'appli : lue, jamais modifiée
const copie = x => JSON.parse(JSON.stringify(x));
const fr = n => String(Math.round(n*100)/100).replace('.',',');
// Accepte 12,5 comme 12.5 ; renvoie NaN si ce n'est pas un nombre positif
function lireNombre(texte){
  const t=String(texte??'').trim().replace(',','.');
  return /^\d*\.?\d+$|^\d+\.$/.test(t) && Number(t)>0 ? Number(t) : NaN;
}
function lireCle(cle){
  try {
    const d=JSON.parse(localStorage.getItem(cle));
    return d && Array.isArray(d.bagues) && Array.isArray(d.fraises) ? d : null;
  } catch(e){ return null; }
}
let outils = lireCle(CLE_OUTILS) || lireCle(CLE_ANCIENNE) || copie(DEPART);
const enregistrer = () => localStorage.setItem(CLE_OUTILS, JSON.stringify(outils));
let gabarit = localStorage.getItem(CLE_GABARIT)==='creux' ? 'creux' : 'plein';
let mode = 'une';

// --- Calcul ---
// Le bord taillé côté intérieur du trajet est à (bague - fraise)/2 du gabarit,
// le bord côté extérieur à (bague + fraise)/2. La pièce s'ajuste dans son logement
// quand les deux bords tombent au même endroit :
//   (petite bague + sa fraise)/2 = (grosse bague - sa fraise)/2 = décalage
// Pièce = tenon, logement = mortaise.
// Gabarit tenon ('plein') : grosse bague = tenon, petite bague = mortaise. Gabarit mortaise ('creux') : l'inverse.
function chercherCouples(bagues, fraises, avecDeux){
  const trouves=new Map();
  for(const petite of bagues) for(const grosse of bagues){
    if(grosse.ext<=petite.ext) continue;
    for(const f1 of fraises) for(const f2 of fraises){
      if((f1!==f2)!==avecDeux) continue;
      if(f1>petite.int || f2>grosse.int) continue; // la fraise doit passer dans la bague
      const decalage=(petite.ext+f1)/2;
      if(Math.abs(decalage-(grosse.ext-f2)/2)>=TOLERANCE) continue;
      trouves.set([petite.ext,f1,grosse.ext,f2].join('_'), {
        petite:{bague:petite.ext, fraise:f1}, grosse:{bague:grosse.ext, fraise:f2}, decalage,
        // Diamètre de fraise égal à l'intérieur de la bague : aucun jeu, elle frotterait
        auRas:[[petite,f1],[grosse,f2]].filter(([b,f])=>b.int-f<0.1).map(([b,f])=>({bague:b.ext, fraise:f})),
      });
    }
  }
  return [...trouves.values()].sort((a,b)=>a.decalage-b.decalage || a.grosse.bague-b.grosse.bague);
}

// Cote du gabarit pour une pièce finie donnée ; NaN si c'est impossible
function coteGabarit(cote, couple, type){
  if(type==='plein') return cote>2*couple.decalage ? cote-2*couple.decalage : NaN;
  return cote>couple.grosse.fraise ? cote+2*couple.decalage : NaN;
}

const baguesValides = () => outils.bagues.map(b=>({ext:lireNombre(b.ext), int:lireNombre(b.int)})).filter(b=>b.int<b.ext);
const fraisesValides = () => [...new Set(outils.fraises.map(f=>lireNombre(f.d)).filter(d=>!isNaN(d)))].sort((a,b)=>a-b);

// --- Onglets ---
function ouvrirOnglet(evt, nom){
  document.querySelectorAll('.tablink').forEach(b=>b.classList.remove('active'));
  evt.currentTarget.classList.add('active');
  el('outils').style.display=nom==='outils' ? 'block' : 'none';
  el('calcul').style.display=nom==='outils' ? 'none' : 'block';
  if(nom!=='outils'){ mode=nom; afficherCalcul(); }
}

function choisirGabarit(type){
  gabarit=type;
  localStorage.setItem(CLE_GABARIT,type);
  afficherCalcul();
}

// --- Affichage des couples ---
function afficherCalcul(){
  const plein=gabarit==='plein';
  el('btnPlein').classList.toggle('actif',plein);
  el('btnCreux').classList.toggle('actif',!plein);
  el('aideGabarit').textContent=plein
    ? "Gabarit plein, en forme de tenon : la bague tourne autour. Grosse bague = tenon, petite bague = mortaise. Retirez ensuite le gabarit pour vider le milieu de la mortaise."
    : "Gabarit avec une ouverture, en forme de mortaise : la bague tourne à l'intérieur. Grosse bague = mortaise, petite bague = tenon.";
  const choix=el('filtreFraise'), avant=choix.value, fraises=fraisesValides();
  choix.innerHTML='';
  choix.add(new Option('Toutes',''));
  fraises.forEach(d=>choix.add(new Option(`Ø ${fr(d)} mm`,d)));
  choix.value=fraises.includes(Number(avant)) ? avant : '';
  afficherCouples();
}

function afficherCouples(){
  const filtre=Number(el('filtreFraise').value), texteCote=el('cote').value.trim(), cote=lireNombre(texteCote);
  const liste=chercherCouples(baguesValides(),fraisesValides(),mode==='deux')
    .filter(c=>!filtre || c.petite.fraise===filtre || c.grosse.fraise===filtre);
  el('titreCouples').textContent=liste.length ? `Couples possibles : ${liste.length}` : 'Couples possibles :';
  const zone=el('couples');
  zone.innerHTML='';
  if(texteCote && isNaN(cote)) zone.innerHTML='<div class="alerte">Entrez une cote valide, par exemple 100 ou 85,5.</div>';
  if(!liste.length){
    zone.insertAdjacentHTML('beforeend','<div class="result-card">Aucun couple possible avec ces outils.<br>Ajoutez une bague ou une fraise dans « Mes outils ».</div>');
    return;
  }
  liste.forEach(c=>{
    const [piece,logement]=gabarit==='plein' ? [c.grosse,c.petite] : [c.petite,c.grosse];
    const texte=o=>`Bague ${fr(o.bague)} / Fraise ${fr(o.fraise)}`;
    let gab='';
    if(!isNaN(cote)){
      const g=coteGabarit(cote,c,gabarit);
      gab=isNaN(g) ? '<div class="alerte">Tenon trop petit pour ce couple.</div>'
        : `<div>${gabarit==='plein' ? 'Gabarit' : 'Ouverture du gabarit'} : <strong>${fr(g)} mm</strong></div>`;
    }
    const ras=c.auRas.map(o=>`<div class="alerte">Fraise ${fr(o.fraise)} au ras de la bague ${fr(o.bague)} : vérifiez qu'elle ne frotte pas.</div>`).join('');
    const carte=document.createElement('div');
    carte.className='result-card couple';
    carte.innerHTML=`<div class="ligne piece"><span>Tenon</span><span class="outils">${texte(piece)}</span></div>
      <div class="ligne logement"><span>Mortaise</span><span class="outils">${texte(logement)}</span></div>
      <div class="big">Décalage : ${fr(c.decalage)} mm</div>${gab}${ras}`;
    carte.onclick=()=>{
      el('grandResultat').innerHTML=`<div class="petit">Tenon</div>${texte(piece)}<div class="petit" style="margin-top:20px">Mortaise</div>${texte(logement)}`;
      el('overlayInfo').innerHTML=`<strong>Décalage : ${fr(c.decalage)} mm par côté</strong><br>Gabarit ${gabarit==='plein' ? 'plus petit' : 'plus grand'} que le tenon fini.${gab}
        <div style="font-size:16px;margin-top:8px">Angles rentrants du gabarit : rayon de ${fr(c.grosse.bague/2)} mm minimum, sinon la grosse bague ne suit pas la forme.</div>`;
      el('fullscreenResult').style.display='flex';
    };
    zone.appendChild(carte);
  });
}
function fermerResult(){ el('fullscreenResult').style.display='none'; }

// --- Mes outils ---
function afficherOutils(){
  remplirListe('bagues',el('listeBagues'),['ext','int']);
  remplirListe('fraises',el('listeFraises'),['d']);
}
const nomsChamps = {ext:'Diamètre extérieur de la bague', int:'Diamètre intérieur de la bague', d:'Diamètre de la fraise'};
function remplirListe(type, zone, champs){
  zone.innerHTML='';
  outils[type].forEach((outil,i)=>{
    const ligne=document.createElement('div');
    ligne.className='ligne-outil';
    const saisies=champs.map(champ=>{
      const s=document.createElement('input');
      s.type='text'; s.inputMode='decimal'; s.autocomplete='off';
      s.setAttribute('aria-label',nomsChamps[champ]);
      s.value=String(outil[champ]??'').replace('.',',');
      s.oninput=()=>{ outil[champ]=s.value; enregistrer(); verifier(); };
      return s;
    });
    // En rouge : valeur illisible, ou intérieur plus grand que l'extérieur. La ligne est alors ignorée.
    const verifier=()=>{
      const v=saisies.map(s=>lireNombre(s.value));
      saisies.forEach((s,k)=>s.classList.toggle('erreur', (s.value.trim()!=='' && isNaN(v[k])) || (k===1 && v[1]>=v[0])));
    };
    verifier();
    const suppr=document.createElement('button');
    suppr.className='suppr'; suppr.textContent='×';
    suppr.setAttribute('aria-label','Supprimer');
    suppr.onclick=()=>{ outils[type].splice(i,1); enregistrer(); afficherOutils(); };
    ligne.append(...saisies,suppr);
    zone.appendChild(ligne);
  });
}
function ajouter(type){
  outils[type].push(type==='bagues' ? {ext:'', int:''} : {d:''});
  enregistrer();
  afficherOutils();
  const lignes=el(type==='bagues' ? 'listeBagues' : 'listeFraises').children;
  lignes[lignes.length-1].querySelector('input').focus();
}
function remettreDepart(){
  if(!confirm('Effacer vos bagues et vos fraises, et remettre la liste de départ ?')) return;
  outils=copie(DEPART);
  enregistrer();
  afficherOutils();
}

// --- Démarrage ---
afficherOutils();
afficherCalcul();

// --- Mode hors ligne ---
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('service-worker.js').catch(err=>console.error('Erreur SW:',err));
}
