export function authenticatedDisplayName(user, profile){
 const role=typeof profile?.profile==="string"?profile.profile.toUpperCase():"";
 return [profile?.full_name,user?.user_metadata?.full_name,user?.user_metadata?.name,user?.user_metadata?.display_name,user?.user_metadata?.nome, [user?.user_metadata?.given_name,user?.user_metadata?.family_name].filter(Boolean).join(" ")]
  .filter(value=>typeof value==="string")
  .map(value=>value.trim())
  .find(value=>value&&!/^(usuário plenium|atendente · [a-f0-9]{8})$/i.test(value)&&value.toUpperCase()!==role)||"";
}
