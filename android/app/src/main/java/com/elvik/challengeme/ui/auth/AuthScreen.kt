package com.elvik.challengeme.ui.auth

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.elvik.challengeme.R
import com.elvik.challengeme.di.AppContainer
import com.elvik.challengeme.ui.components.BrandFooter
import com.elvik.challengeme.ui.components.GoldButton
import com.elvik.challengeme.ui.components.localizedErrorText
import com.elvik.challengeme.ui.theme.Gold

@Composable
fun AuthScreen(container: AppContainer, onAuthenticated: () -> Unit) {
    val vm: AuthViewModel = viewModel(factory = container.viewModelFactory)
    val user by vm.user.collectAsStateWithLifecycle(initialValue = null)
    val busy by vm.busy.collectAsStateWithLifecycle()
    val error by vm.error.collectAsStateWithLifecycle()

    LaunchedEffect(user) { if (user != null) onAuthenticated() }

    Column(
        Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text("CHALLENGE", style = MaterialTheme.typography.headlineLarge, color = MaterialTheme.colorScheme.onBackground)
        Text("ME", style = MaterialTheme.typography.headlineMedium, color = Gold)
        Text(stringResource(R.string.product_by), color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(8.dp))
        Text(stringResource(R.string.auth_subtitle), textAlign = TextAlign.Center, color = MaterialTheme.colorScheme.onSurfaceVariant)

        Spacer(Modifier.height(32.dp))
        if (vm.isRegistering.value) {
            OutlinedTextField(value = vm.username.value, onValueChange = { vm.username.value = it }, label = { Text(stringResource(R.string.username)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(value = vm.email.value, onValueChange = { vm.email.value = it }, label = { Text(stringResource(R.string.email)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(value = vm.displayName.value, onValueChange = { vm.displayName.value = it }, label = { Text(stringResource(R.string.display_name)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
        } else {
            OutlinedTextField(value = vm.email.value, onValueChange = { vm.email.value = it }, label = { Text(stringResource(R.string.email)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
        }
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = vm.password.value, onValueChange = { vm.password.value = it },
            label = { Text(stringResource(R.string.password)) }, singleLine = true,
            visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(8.dp))
        error?.let { Text(localizedErrorText(it), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        Spacer(Modifier.height(12.dp))
        GoldButton(if (vm.isRegistering.value) stringResource(R.string.register) else stringResource(R.string.login), { vm.submit(onAuthenticated) }, enabled = !busy)
        TextButton(onClick = { vm.toggleMode() }) {
            Text(if (vm.isRegistering.value) stringResource(R.string.login) else stringResource(R.string.register), color = Gold)
        }
        Text(stringResource(R.string.forgot_password), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
        BrandFooter()
    }
}
