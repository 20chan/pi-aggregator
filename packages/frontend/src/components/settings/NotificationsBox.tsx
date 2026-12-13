import { Box } from '@pi-aggregator/design/components';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  currentPushSubscription,
  disablePush,
  enablePush,
  pushSupported,
  testPush,
} from '#/lib/api';
import { buttonClass } from '../ui';

export function NotificationsBox() {
  const queryClient = useQueryClient();
  const supported = pushSupported();
  const subscription = useQuery({
    queryKey: ['push-subscription'],
    queryFn: currentPushSubscription,
    enabled: supported,
  });
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['push-subscription'] });
  const enable = useMutation({ mutationFn: enablePush, onSuccess: refresh });
  const disable = useMutation({ mutationFn: disablePush, onSuccess: refresh });
  const test = useMutation({ mutationFn: testPush });
  const error = enable.error ?? disable.error ?? test.error;

  return (
    <Box>
      <Box.Header title="notifications" uppercase />
      <p className="text-muted text-sm mb-2">
        Get notified on this device when an agent finishes, needs input or
        fails. On iPhone, add this app to the home screen first.
      </p>
      {!supported ? (
        <p className="text-muted">This browser does not support web push.</p>
      ) : subscription.data ? (
        <div className="flex flex-row flex-wrap gap-1 items-center">
          <span className="text-green mr-2">on for this device</span>
          <button
            type="button"
            className={buttonClass}
            disabled={test.isPending}
            onClick={() => test.mutate()}
          >
            send test
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={disable.isPending}
            onClick={() => disable.mutate()}
          >
            turn off
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={buttonClass}
          disabled={enable.isPending}
          onClick={() => enable.mutate()}
        >
          turn on for this device
        </button>
      )}
      {error && <div className="text-red mt-1">{error.message}</div>}
    </Box>
  );
}
