import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import 'auth_provider.dart';

class ChangePasswordScreen extends ConsumerStatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  ConsumerState<ChangePasswordScreen> createState() =>
      _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends ConsumerState<ChangePasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _currentCtrl = TextEditingController();
  final _newCtrl = TextEditingController();

  @override
  void dispose() {
    _currentCtrl.dispose();
    _newCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = ClinicStrings.of(context);
    final auth = ref.watch(authProvider);

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: ErpCard(
              padding: const EdgeInsets.all(ErpSpacing.lg),
              child: Form(
                key: _formKey,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(s.changePassword, style: ErpTypography.h1(context)),
                    const SizedBox(height: ErpSpacing.md),
                    if (auth.error != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Text(auth.error!,
                            style: const TextStyle(color: ErpColors.danger)),
                      ),
                    ErpTextField(
                      label: s.currentPassword,
                      controller: _currentCtrl,
                      obscureText: true,
                      validator: (v) =>
                          (v == null || v.isEmpty) ? s.requiredField : null,
                    ),
                    const SizedBox(height: ErpSpacing.sm),
                    ErpTextField(
                      label: s.newPassword,
                      controller: _newCtrl,
                      obscureText: true,
                      validator: (v) => (v == null || v.length < 8)
                          ? s.t('Min 8 characters', '٨ أحرف على الأقل')
                          : null,
                    ),
                    const SizedBox(height: ErpSpacing.md),
                    ErpButton(
                      label: s.save,
                      isLoading: auth.isLoading,
                      onPressed: () async {
                        if (!(_formKey.currentState?.validate() ?? false)) {
                          return;
                        }
                        await ref
                            .read(authProvider.notifier)
                            .changePassword(_currentCtrl.text, _newCtrl.text);
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
