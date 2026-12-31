import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../features/admin/presentation/users_roles_screen.dart';
import '../../features/appointments/presentation/appointments_screen.dart';
import '../../features/auth/presentation/auth_provider.dart';
import '../../features/auth/presentation/change_password_screen.dart';
import '../../features/auth/presentation/login_screen.dart';
import '../../features/auth/presentation/register_screen.dart';
import '../../features/billing/presentation/billing_screen.dart';
import '../../features/dashboard/presentation/dashboard_screen.dart';
import '../../features/expenses/presentation/expenses_screen.dart';
import '../../features/inventory/presentation/inventory_screen.dart';
import '../../features/laboratory/presentation/laboratory_screen.dart';
import '../../features/medical_records/presentation/medical_records_screen.dart';
import '../../features/notifications/presentation/notifications_screen.dart';
import '../../features/organization/presentation/branches_screen.dart';
import '../../features/patients/presentation/patients_screen.dart';
import '../../features/prescriptions/presentation/prescriptions_screen.dart';
import '../../features/queue/presentation/queue_screen.dart';
import '../../features/reports/presentation/reports_screen.dart';
import '../../features/services/presentation/services_screen.dart';
import '../../features/settings/presentation/settings_screen.dart';
import '../../features/staff/presentation/staff_screen.dart';
import '../widgets/clinic_shell.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final isAuthenticated =
      ref.watch(authProvider.select((s) => s.accessToken != null));
  final mustChangePassword =
      ref.watch(authProvider.select((s) => s.mustChangePassword));

  return GoRouter(
    initialLocation: '/login',
    redirect: (context, state) {
      final path = state.uri.path;
      final onAuth = path == '/login' || path == '/register';
      final onChangePass = path == '/change-password';

      if (!isAuthenticated && !onAuth) return '/login';
      if (isAuthenticated && mustChangePassword && !onChangePass) {
        return '/change-password';
      }
      if (isAuthenticated && !mustChangePassword && (onAuth || onChangePass)) {
        return '/dashboard';
      }
      return null;
    },
    routes: [
      GoRoute(path: '/login', builder: (_, __) => const LoginScreen()),
      GoRoute(path: '/register', builder: (_, __) => const RegisterScreen()),
      GoRoute(
          path: '/change-password',
          builder: (_, __) => const ChangePasswordScreen()),
      ShellRoute(
        builder: (context, state, child) =>
            ClinicShell(currentLocation: state.uri.path, child: child),
        routes: [
          GoRoute(
              path: '/dashboard', builder: (_, __) => const DashboardScreen()),
          GoRoute(
              path: '/patients', builder: (_, __) => const PatientsScreen()),
          GoRoute(
              path: '/appointments',
              builder: (_, __) => const AppointmentsScreen()),
          GoRoute(path: '/queue', builder: (_, __) => const QueueScreen()),
          GoRoute(path: '/staff', builder: (_, __) => const StaffScreen()),
          GoRoute(
              path: '/medical-records',
              builder: (_, __) => const MedicalRecordsScreen()),
          GoRoute(
              path: '/prescriptions',
              builder: (_, __) => const PrescriptionsScreen()),
          GoRoute(
              path: '/services', builder: (_, __) => const ServicesScreen()),
          GoRoute(
              path: '/laboratory',
              builder: (_, __) => const LaboratoryScreen()),
          GoRoute(path: '/billing', builder: (_, __) => const BillingScreen()),
          GoRoute(
              path: '/expenses', builder: (_, __) => const ExpensesScreen()),
          GoRoute(
              path: '/inventory', builder: (_, __) => const InventoryScreen()),
          GoRoute(path: '/reports', builder: (_, __) => const ReportsScreen()),
          GoRoute(
              path: '/notifications',
              builder: (_, __) => const NotificationsScreen()),
          GoRoute(path: '/users', builder: (_, __) => const UsersRolesScreen()),
          GoRoute(
              path: '/branches', builder: (_, __) => const BranchesScreen()),
          GoRoute(
              path: '/settings', builder: (_, __) => const SettingsScreen()),
        ],
      ),
    ],
  );
});
