// Break ties by primary key so identical names and upload dates stay in a stable order.
export async function inventoryCatalog(supabase,tenantId,{activeOnly=false,fields='*',images=false}={}){
  const table=images?'tenant_inventory_images':'tenant_inventory_items';
  const order=images?'sort_order.asc,created_at.asc,id.asc':'name.asc,id.asc';
  const active=activeOnly&&!images?'&is_active=eq.true':'';
  const query=`${table}?tenant_id=eq.${encodeURIComponent(tenantId)}${active}&select=${fields}&order=${order}`;
  const rows=[],limit=500;
  for(let offset=0;;offset+=limit){
    const page=await supabase(`${query}&limit=${limit}&offset=${offset}`);
    if(!Array.isArray(page))throw new Error('Could not load the inventory catalog.');
    rows.push(...page);
    if(page.length<limit)return rows;
  }
}
