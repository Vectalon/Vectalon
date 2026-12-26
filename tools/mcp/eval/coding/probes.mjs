// Private to the verifier. Never sent to clients.
export const probes={
  ms:`const assert=require('node:assert/strict'),ms=require('./')
for(const [input,value] of [['1 fortnight',1209600000],['.5FORTNIGHTS',604800000],['-2.25 fortnights',-2721600000],['0Fortnight',0],['1fortnightly',undefined],['1 w',604800000],[1209600000,'14d']])assert.equal(ms(input),value)
console.log('verified')`,
  slug:`from slugify import slugify
for text,stop in [('Cat ALL cat ALL Cat',['ALL','Cat']),('x x z x',['x']),('A new A a word',['a','word']),('simple test SIMPLE',['absent','test']),('only',['only'])]:
 for lower in [False,True]:
  want=slugify(text,stopwords=stop,lowercase=lower)
  assert slugify(text,stopwords=iter(stop),lowercase=lower)==want
  assert slugify(text,stopwords=(s for s in stop),lowercase=lower)==want
assert slugify('KEEP drop KEEP Drop',stopwords=iter(['drop']),lowercase=False)=='KEEP-KEEP-Drop'
print('verified')`
}
