let lastHospitalId: string | null = null;

/** The hospital the last pre-alert went to, so the demo inbox opens on it. */
export const setLastAlertHospital = (id: string) => {
  lastHospitalId = id;
};
export const getLastAlertHospital = () => lastHospitalId;
