package com.elvik.challengeme.ui.challenge

import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil.compose.AsyncImage
import com.elvik.challengeme.R
import com.elvik.challengeme.di.AppContainer
import com.elvik.challengeme.ui.components.*
import com.elvik.challengeme.ui.theme.Gold

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChallengeDetailScreen(container: AppContainer, challengeId: String, onBack: () -> Unit, onSignedOut: () -> Unit) {
    val vm: ChallengeDetailViewModel = viewModel(factory = container.viewModelFactory)
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val message by vm.message
    val error by vm.error
    val busy by vm.busy
    val filePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) vm.attachFile(context, uri)
    }

    LaunchedEffect(challengeId) { vm.load(challengeId); vm.open() }
    LaunchedEffect(message) { message?.let { Toast.makeText(context, it, Toast.LENGTH_LONG).show() } }
    LaunchedEffect(error) { error?.let { Toast.makeText(context, it, Toast.LENGTH_LONG).show() } }

    Scaffold(topBar = { AppTopBar(stringResource(R.string.challenge_details), onBack) }) { padding ->
        if (state.loading) LoadingBox()
        else if (state.error != null) ErrorBox(state.error!!) { vm.load(challengeId) }
        else if (state.data != null) {
            val challenge = state.data!!
            LazyColumn(Modifier.padding(padding).fillMaxSize()) {
                item {
                    ChallengeCover(
                        challenge = challenge,
                        modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f)
                    )
                }
                item {
                    Column(Modifier.padding(20.dp)) {
                        Text(categoryLabel(challenge.categoryId), color = Gold, style = MaterialTheme.typography.labelMedium)
                        Text(challenge.title, style = MaterialTheme.typography.headlineMedium)
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Chip("${stringResource(R.string.difficulty)} ${challenge.difficulty}/5")
                            Chip(stringResource(R.string.points_available, challenge.basePoints))
                            Chip(challenge.submissionType)
                        }
                    }
                }
                item { SectionTitle(stringResource(R.string.objective)); Text(challenge.objective, Modifier.padding(horizontal = 20.dp)) }
                item { SectionTitle(stringResource(R.string.description)); Text(challenge.description, Modifier.padding(horizontal = 20.dp)) }
                if (challenge.referenceImages.isNotEmpty()) {
                    item { SectionTitle(stringResource(R.string.reference_images)) }
                    item {
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 20.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            itemsIndexed(challenge.referenceImages) { _, imageUrl ->
                                AsyncImage(
                                    model = imageUrl,
                                    contentDescription = null,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .width(180.dp)
                                        .height(110.dp)
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(MaterialTheme.colorScheme.surfaceVariant)
                                )
                            }
                        }
                    }
                }
                item { SectionTitle(stringResource(R.string.instructions)); Text(challenge.instructions, Modifier.padding(horizontal = 20.dp)) }
                item {
                    SectionTitle(stringResource(R.string.evaluation_criteria))
                    challenge.evaluationCriteria.forEach { Text("• $it", Modifier.padding(horizontal = 20.dp, vertical = 2.dp)) }
                }
                if (challenge.questions.isNotEmpty()) {
                    item { SectionTitle("Questions") }
                    itemsIndexed(challenge.questions) { index, question ->
                        Column(Modifier.padding(horizontal = 20.dp, vertical = 8.dp)) {
                            Text("${index + 1}. ${question.prompt}", style = MaterialTheme.typography.titleSmall)
                            question.options.forEachIndexed { optionIndex, option ->
                                Row(Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
                                    RadioButton(
                                        selected = vm.answers[question.id] == optionIndex.toString(),
                                        onClick = { vm.answers[question.id] = optionIndex.toString() }
                                    )
                                    Text(option, Modifier.padding(top = 10.dp))
                                }
                            }
                        }
                    }
                } else {
                    item {
                        Column(Modifier.padding(20.dp)) {
                            OutlinedTextField(
                                value = vm.textAnswer.value,
                                onValueChange = { vm.textAnswer.value = it },
                                label = { Text(stringResource(R.string.your_answer)) },
                                minLines = 5,
                                modifier = Modifier.fillMaxWidth()
                            )
                            if (challenge.submissionType in listOf("image", "video", "file")) {
                                Spacer(Modifier.height(10.dp))
                                Button(onClick = { filePicker.launch("*/*") }) { Text(stringResource(R.string.file_picker)) }
                                vm.attachedMediaId.value?.let { Text(stringResource(R.string.upload_success), color = Gold, style = MaterialTheme.typography.bodySmall) }
                                Text(stringResource(R.string.manual_review_notice), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
                item {
                    Spacer(Modifier.height(12.dp))
                    GoldButton(stringResource(R.string.start_challenge), { vm.start() })
                    GoldButton(stringResource(R.string.submit), { vm.submit() }, enabled = !busy)
                    TextButton(onClick = { vm.skip(); onBack() }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.skip)) }
                    Spacer(Modifier.height(24.dp))
                }
                item { BrandFooter() }
            }
        }
    }
}
