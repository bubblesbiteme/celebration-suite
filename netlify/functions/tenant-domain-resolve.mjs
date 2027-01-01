import {json} from './_shared.mjs';
import {findVerifiedDomain, isPlatformHost} from './_client-domain.mjs';

export default async request => {
  const {hostname, searchParams} = new URL(request.url);
  if (isPlatformHost(hostname)) return json({platform:true, tenant:null});
  try {
    const match = await findVerifiedDomain(hostname, {branding:searchParams.get('check') !== '1'});
    return match ? json(match) : json({tenant:null}, 404);
  } catch {
    return json({error:'Unable to check this portal address right now.'}, 503);
  }
};
