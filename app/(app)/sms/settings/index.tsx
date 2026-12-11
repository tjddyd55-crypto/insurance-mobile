import { useAuth } from '../../../../src/auth/AuthProvider';
import { SmsPcOnlyScreen } from '../../../../src/features/sms/SmsPcOnlyScreen';
import { SmsScreen } from '../../../../src/features/sms/SmsScreen';

export default function Screen() {
  const { user } = useAuth();
  return user?.role === 'USER' ? <SmsScreen /> : <SmsPcOnlyScreen />;
}
