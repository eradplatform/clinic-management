import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import 'auth_provider.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _slugCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _nameArCtrl = TextEditingController();
  final _userCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _fullNameCtrl = TextEditingController();
  final _passCtrl = TextEditingController();

  @override
  void dispose() {
    _slugCtrl.dispose();
    _nameCtrl.dispose();
    _nameArCtrl.dispose();
    _userCtrl.dispose();
    _emailCtrl.dispose();
    _fullNameCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    await ref.read(authProvider.notifier).registerClinic(
          slug: _slugCtrl.text,
          tenantName: _nameCtrl.text,
          tenantNameAr: _nameArCtrl.text,
          adminUsername: _userCtrl.text,
          adminEmail: _emailCtrl.text,
          adminFullName: _fullNameCtrl.text,
          adminPassword: _passCtrl.text,
        );
  }

  @override
  Widget build(BuildContext context) {
    final s = ClinicStrings.of(context);
    final auth = ref.watch(authProvider);

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(ErpSpacing.lg),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: ErpCard(
                padding: const EdgeInsets.all(ErpSpacing.lg),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(s.registerClinic, style: ErpTypography.h1(context)),
                      const SizedBox(height: ErpSpacing.md),
                      if (auth.error != null) ...[
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: ErpColors.dangerSoftLight,
                            borderRadius: BorderRadius.circular(ErpRadius.md),
                          ),
                          child: Text(auth.error!,
                              style: const TextStyle(color: ErpColors.danger)),
                        ),
                        const SizedBox(height: ErpSpacing.md),
                      ],
                      ErpTextField(
                        label: s.clinicName,
                        controller: _nameCtrl,
                        validator: (v) => (v == null || v.trim().isEmpty)
                            ? s.requiredField
                            : null,
                      ),
                      const SizedBox(height: ErpSpacing.sm),
                      ErpTextField(
                        label:
                            s.t('Arabic Clinic Name', 'اسم العيادة بالعربية'),
                        controller: _nameArCtrl,
                      ),
                      const SizedBox(height: ErpSpacing.sm),
                      ErpTextField(
                        label: s.clinicSlug,
                        controller: _slugCtrl,
                        hintText: 'al-shifa-clinic',
                        validator: (v) {
                          if (v == null || v.trim().isEmpty) {
                            return s.requiredField;
                          }
                          if (!RegExp(r'^[a-z0-9-]+$').hasMatch(v.trim())) {
                            return s.t(
                                'Lowercase letters, numbers, hyphens only',
                                'أحرف إنجليزية صغيرة وأرقام وشرطة فقط');
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: ErpSpacing.sm),
                      ErpTextField(
                        label: s.fullName,
                        controller: _fullNameCtrl,
                        validator: (v) => (v == null || v.trim().isEmpty)
                            ? s.requiredField
                            : null,
                      ),
                      const SizedBox(height: ErpSpacing.sm),
                      ErpTextField(
                        label: s.t('Admin Username', 'اسم المستخدم للمدير'),
                        controller: _userCtrl,
                        validator: (v) => (v == null || v.trim().isEmpty)
                            ? s.requiredField
                            : null,
                      ),
                      const SizedBox(height: ErpSpacing.sm),
                      ErpTextField(
                        label: s.email,
                        controller: _emailCtrl,
                        keyboardType: TextInputType.emailAddress,
                        validator: (v) => (v == null || !v.contains('@'))
                            ? s.t('Valid email required',
                                'يرجى إدخال بريد إلكتروني صحيح')
                            : null,
                      ),
                      const SizedBox(height: ErpSpacing.sm),
                      ErpTextField(
                        label: s.password,
                        controller: _passCtrl,
                        obscureText: true,
                        validator: (v) => (v == null || v.length < 8)
                            ? s.t('Minimum 8 characters', '٨ أحرف على الأقل')
                            : null,
                      ),
                      const SizedBox(height: ErpSpacing.md),
                      ErpButton(
                        label: s.registerClinic,
                        icon: Icons.app_registration,
                        isLoading: auth.isLoading,
                        onPressed: _submit,
                      ),
                      const SizedBox(height: ErpSpacing.sm),
                      TextButton(
                        onPressed: () => context.go('/login'),
                        child: Text(s.signIn),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
