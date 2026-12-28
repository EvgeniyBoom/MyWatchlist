// Made-up test data: no real list is stored in the repository.
const H=['ID','Название (укр)','Название (рус)','Оригинальное название','Сезон','Часть','Формат','Категория','Статус','Оценка','Дата изменения','Заметка','ID в базе','Постер','Франшиза','Жанры','Дата выхода'];
const ST=['Просмотрено','В планах','Смотрю','Отложено','Брошено'];
function makeList({anime=110,films=14,series=8,cartoons=5}={}){
  const rows=[H];let id=1;
  const add=(cat,i,extra={})=>{const n=extra.name||`${cat} ${i}`;
    rows.push([id++,`${n} (укр)`,`${n} (рус)`,`${n} Original`,extra.season||1,'',cat==='Фильмы'?'Фильм':'Сериал',cat,extra.status||ST[i%ST.length],i%4?(i%10)+1:'',
      '2026-12-01 10:00',extra.note||'',extra.ext||'','',extra.fr||'','Action, Comedy',`20${String(10+i%15)}-04-0${1+i%8}`]);};
  for(let i=1;i<=anime;i++)add('Аниме',i,{note:i%25===0?'проверить: нет ID':''});
  // one franchise with three seasons
  for(let s=1;s<=3;s++)add('Аниме',999,{name:'Тестовая франшиза',season:s,fr:'fr:test',status:'Просмотрено'});
  for(let i=1;i<=films;i++)add('Фильмы',i);
  for(let i=1;i<=series;i++)add('Сериалы',i);
  for(let i=1;i<=cartoons;i++)add('Мультфильмы',i);
  return rows;
}
module.exports={H,makeList};
