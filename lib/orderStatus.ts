import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ColorScheme } from '@/constants/colors';
import type { Order } from '@/context/DataContext';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export type StatusLook = {
  labelKey: string;
  color: string;
  /** Soft tinted background for badges. */
  bg: string;
  icon: IconName;
  /** 0–3 position on the delivery progress bar; -1 for cancelled. */
  step: number;
};

/** One place for how each order status looks (customer screens and admin). */
export function orderStatusLook(status: Order['status'], colors: ColorScheme): StatusLook {
  switch (status) {
    case 'preparing':
      return { labelKey: 'orders.statusPreparing', color: colors.primary, bg: colors.primaryLight, icon: 'restaurant-outline', step: 1 };
    case 'on_the_way':
      return { labelKey: 'orders.statusDelivering', color: colors.info, bg: colors.info + '1F', icon: 'bicycle-outline', step: 2 };
    case 'delivered':
      return { labelKey: 'orders.statusCompleted', color: colors.success, bg: colors.successLight, icon: 'checkmark-circle-outline', step: 3 };
    case 'cancelled':
      return { labelKey: 'orders.statusCancelled', color: colors.error, bg: colors.errorLight, icon: 'close-circle-outline', step: -1 };
    case 'pending':
    default:
      return { labelKey: 'orders.statusPending', color: colors.warning, bg: colors.warning + '1F', icon: 'time-outline', step: 0 };
  }
}

export const isActiveOrder = (o: Order) => o.status === 'pending' || o.status === 'preparing' || o.status === 'on_the_way';
