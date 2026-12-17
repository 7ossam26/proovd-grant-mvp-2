export function assertDatabaseMode(name: string, lab: boolean) {
  const isolated = /^proovd_lab_[a-f0-9]{16}$/.test(name);
  if (
    (lab && !isolated) ||
    (!lab && name.toLowerCase().startsWith("proovd_lab_"))
  )
    throw Error("Pilot database mode mismatch");
}
