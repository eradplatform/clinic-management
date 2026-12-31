import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/theme/theme_provider.dart';
import 'auth_provider.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _usernameCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _rememberMe = false;
  bool _obscure = true;

  @override
  void dispose() {
    _usernameCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    await ref.read(authProvider.notifier).login(
          _usernameCtrl.text,
          _passwordCtrl.text,
          rememberMe: _rememberMe,
        );
  }

  @override
  Widget build(BuildContext context) {
    final s = ClinicStrings.of(context);
    final auth = ref.watch(authProvider);
    final locale = ref.watch(localeProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(ErpSpacing.lg),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: ErpCard(
                padding: const EdgeInsets.all(ErpSpacing.lg),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Expanded(
                            child: Row(
                              children: [
                                Container(
                                  width: 42,
                                  height: 42,
                                  decoration: BoxDecoration(
                                    gradient: const LinearGradient(
                                      colors: [
                                        Color(0xFF0D9488),
                                        Color(0xFF0891B2)
                                      ],
                                    ),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: const Icon(
                                      Icons.local_hospital_rounded,
                                      color: Colors.white),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(s.appName,
                                          style: ErpTypography.h2(context),
                                          overflow: TextOverflow.ellipsis),
                                      Text(s.appSubtitle,
                                          style: ErpTypography.caption(context),
                                          overflow: TextOverflow.ellipsis),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Row(
                            children: [
                              IconButton(
                                tooltip: isDark ? s.lightTheme : s.darkTheme,
                                icon: Icon(
                                    isDark ? Icons.light_mode : Icons.dark_mode,
                                    size: 20),
                                onPressed: () => ref
                                        .read(themeModeProvider.notifier)
                                        .state =
                                    isDark ? ThemeMode.light : ThemeMode.dark,
                              ),
                              TextButton(
                                onPressed: () =>
                                    ref.read(localeProvider.notifier).state =
                                        locale.languageCode == 'ar'
                                            ? const Locale('en')
                                            : const Locale('ar'),
                                child: Text(locale.languageCode == 'ar'
                                    ? 'EN'
                                    : 'عربي'),
                              ),
                            ],
                          ),
                        ],
                      ),
                      const SizedBox(height: ErpSpacing.lg),
                      Text(s.signIn, style: ErpTypography.h1(context)),
                      const SizedBox(height: ErpSpacing.md),
                      if (auth.error != null) ...[
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: ErpColors.dangerSoftLight,
                            borderRadius: BorderRadius.circular(ErpRadius.md),
                          ),
                          child: Text(
                            auth.error!,
                            style: const TextStyle(
                                color: ErpColors.danger, fontSize: 12.5),
                          ),
                        ),
                        const SizedBox(height: ErpSpacing.md),
                      ],
                      ErpTextField(
                        label: s.usernameOrEmail,
                        controller: _usernameCtrl,
                        prefixIcon: Icons.person_outline,
                        validator: (v) => (v == null || v.trim().isEmpty)
                            ? s.requiredField
                            : null,
                        onSubmitted: (_) => _submit(),
                      ),
                      const SizedBox(height: ErpSpacing.md),
                      ErpTextField(
                        label: s.password,
                        controller: _passwordCtrl,
                        obscureText: _obscure,
                        prefixIcon: Icons.lock_outline,
                        suffixIcon: IconButton(
                          icon: Icon(
                              _obscure
                                  ? Icons.visibility
                                  : Icons.visibility_off,
                              size: 18),
                          onPressed: () => setState(() => _obscure = !_obscure),
                        ),
                        validator: (v) =>
                            (v == null || v.isEmpty) ? s.requiredField : null,
                        onSubmitted: (_) => _submit(),
                      ),
                      const SizedBox(height: ErpSpacing.xs),
                      CheckboxListTile(
                        value: _rememberMe,
                        onChanged: (v) =>
                            setState(() => _rememberMe = v ?? false),
                        title: Text(s.rememberMe,
                            style: ErpTypography.caption(context)),
                        contentPadding: EdgeInsets.zero,
                        controlAffinity: ListTileControlAffinity.leading,
                        dense: true,
                      ),
                      const SizedBox(height: ErpSpacing.md),
                      ErpButton(
                        label: s.signIn,
                        icon: Icons.login,
                        isLoading: auth.isLoading,
                        onPressed: _submit,
                      ),
                      const SizedBox(height: ErpSpacing.sm),
                      TextButton(
                        onPressed: () => context.go('/register'),
                        child: Text(s.registerClinic),
                      ),
                      if (kIsWeb) ...[
                        const SizedBox(height: ErpSpacing.xs),
                        OutlinedButton.icon(
                          icon: const Icon(Icons.play_circle_outline, size: 18),
                          label: Text(
                            s.t(
                              'Try Web Demo (demo / demo123)',
                              'دخول تجريبي للويب (demo / demo123)',
                            ),
                          ),
                          onPressed: auth.isLoading
                              ? null
                              : () async {
                                  _usernameCtrl.text = 'demo';
                                  _passwordCtrl.text = 'demo123';
                                  await ref
                                      .read(authProvider.notifier)
                                      .login('demo', 'demo123');
                                },
                        ),
                      ],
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
