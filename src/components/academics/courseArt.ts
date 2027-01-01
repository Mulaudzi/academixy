export const subjects=['code','maths','business','sport','geography','art','writing','science']
export function defaultCover(group:{name:string;campus_art?:string},name=group.name) {
  if(group.campus_art&&subjects.includes(group.campus_art))return '/academixy-art/subject-'+group.campus_art+'.svg';
  const art = /code|comput|program|software|technol/i.test(name)?'code'
    : /math|statistic|algebra/i.test(name)?'maths'
    : /business|commerce|account/i.test(name)?'business'
    : /sport|physical education/i.test(name)?'sport'
    : /geograph|environment/i.test(name)?'geography'
    : /art|design|music/i.test(name)?'art'
    : /writ|language|literature/i.test(name)?'writing'
    : /chem|science|biolog|physics/i.test(name)?'science'
    : subjects[Array.from(name).reduce((n,c)=>(31*n+c.charCodeAt(0))>>>0,0)%subjects.length];
  return import.meta.env.BASE_URL+'academixy-art/subject-'+art+'.svg';
}

