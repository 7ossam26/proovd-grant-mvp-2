import { Navigate, useParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';

/** Keep previously shared draft links working after retiring the type chooser. */
export function CampaignTypeStep() {
  const { token = '' } = useParams();
  return <Navigate to={founderFlowPath('email', token)} replace />;
}
