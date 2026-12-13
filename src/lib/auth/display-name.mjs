export function authenticatedDisplayName(user, profile){
 const role=typeof profile?.profile==="string"?profile.profile.toUpperCase():"";
 return [profile?.full_name,user?.user_metadata?.full_name,user?.user_metadata?.name]
  .filter(value=>typeof value==="string")
  .map(value=>value.trim())
  .find(value=>value&&value.toUpperCase()!==role)||"";
}
