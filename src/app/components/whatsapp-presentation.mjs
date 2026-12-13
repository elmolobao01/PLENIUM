// Meta identifiers are international. Only format a complete Brazilian number.
export function displayPhone(phone){
 const original=String(phone??"");
 const match=/^\+?55([1-9][0-9])([0-9]{4}|9[0-9]{4})([0-9]{4})$/u.exec(original);
 return match?`(${match[1]}) ${match[2]}-${match[3]}`:original;
}

const emphasisTypes={"*":"strong","_":"em","~":"s"};
const inlineTokens=/(?:[a-z][a-z0-9+.-]*:\/\/|www\.)[^\s<>]+|```[\s\S]*?```|`[^`\n]+`|(?<![\p{L}\p{N}_*~])([*_~])(?!\s|[*_~])([^\n]*?\S|\S)\1(?![\p{L}\p{N}_*~])/giu;

export function whatsappSegments(text){
 const result=[];
 let offset=0;
 for(const match of text.matchAll(inlineTokens)){
  if(match.index>offset)result.push({kind:"text",text:text.slice(offset,match.index)});
  const token=match[0];
  const delimiter=token.startsWith("```")?3:token.startsWith("`")?1:0;
  if(delimiter)result.push({kind:"code",text:token.slice(delimiter,-delimiter)});
  else if(match[1])result.push({kind:emphasisTypes[match[1]],text:match[2]});
  else result.push({kind:"text",text:token});
  offset=match.index+token.length;
 }
 if(offset<text.length)result.push({kind:"text",text:text.slice(offset)});
 return result;
}

export function whatsappPreview(text){
 return whatsappSegments(text).map(part=>part.text).join("");
}
