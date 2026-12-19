import { getHospitals, getOrigins, bundledRegistry, useRequest } from '@/shared/api';

/** Origins from the API. Hospitals from the API, falling back to the bundled registry for the map. */
export function useCrewData() {
  const origins = useRequest(getOrigins);
  const hospitals = useRequest(async () => {
    try {
      return (await getHospitals()).hospitals;
    } catch {
      return bundledRegistry.hospitals;
    }
  });
  return { origins, hospitals: hospitals.data ?? bundledRegistry.hospitals };
}
