package com.parkyfilms.app.reviews

import androidx.annotation.PluralsRes
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.auth.FormPage
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.assetUrl
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.common.resolve
import com.parkyfilms.app.common.text
import com.parkyfilms.app.navigation.Login
import com.parkyfilms.app.navigation.MovieDetail
import com.parkyfilms.app.navigation.ReviewForm
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyField
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.ParkyTopBar
import com.parkyfilms.core.designsystem.component.Poster
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.Reaction
import com.parkyfilms.core.model.Reply
import com.parkyfilms.core.model.Review
import com.parkyfilms.core.model.ReviewPermission
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.dateWithYear
import java.util.Locale
import kotlin.math.roundToInt

private const val STARS = 5

fun average(value: Double): String = String.format(Locale.US, "%.1f", value)

/** Estrellas llenas y vacías: se cuentan sin depender del color */
@Composable
private fun Stars(rating: Int, modifier: Modifier = Modifier) {
    Row(modifier, Arrangement.spacedBy(2.dp)) {
        for (i in 1..STARS) ParkyIcon(if (i <= rating) ParkyIcon.StarFull else ParkyIcon.Star, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary)
    }
}

@Composable
fun ReviewsScreen(
    movieId: Int?,
    onBack: () -> Unit,
    open: (Route) -> Unit,
    model: ReviewsViewModel = hiltViewModel<ReviewsViewModel, ReviewsViewModel.Factory> { it.create(movieId) },
) {
    val state by model.state.collectAsStateWithLifecycle()
    val userId by model.userId.collectAsStateWithLifecycle()
    LifecycleResumeEffect(userId) { model.refresh(); onPauseOrDispose {} }
    Column(Modifier.fillMaxSize().imePadding()) {
        ParkyTopBar(stringResource(if (movieId == null) R.string.my_reviews else R.string.reviews), onBack, stringResource(R.string.back))
        val failure = state.failure
        when {
            state.reviews.isEmpty() && failure != null -> FailureState(failure, model::refresh)
            state.reviews.isEmpty() && state.loading -> Column(Modifier.padding(ParkyTheme.margin).loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) { repeat(4) { Skeleton(Modifier.fillMaxWidth().height(120.dp)) } }
            state.reviews.isEmpty() && movieId == null -> MessageState(ParkyIcon.Star, stringResource(R.string.no_my_reviews), stringResource(R.string.no_my_reviews_help))
            else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding())) {
                failure?.let { item { Notice(it.text(), Modifier.padding(ParkyTheme.margin), if (it == Failure.Offline) NoticeKind.Offline else NoticeKind.Error) } }
                if (movieId != null) item(key = "summary") { Summary(state, movieId, userId != null, open) }
                items(state.reviews, key = { it.id }) { review -> ReviewItem(review, state, userId, mine = movieId == null, model, open) }
                if (state.hasMore) item { ParkyButton(stringResource(R.string.load_more), model::more, Modifier.fillMaxWidth().padding(ParkyTheme.margin), ButtonKind.Secondary, busy = state.loading) }
            }
        }
    }
}

@Composable
private fun Summary(state: ReviewsState, movieId: Int, signedIn: Boolean, open: (Route) -> Unit) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column(Modifier.fillMaxWidth().padding(horizontal = ParkyTheme.margin, vertical = 8.dp), Arrangement.spacedBy(14.dp)) {
        state.movie?.let { Text(it, color = ParkyTheme.colors.title, style = MaterialTheme.typography.headlineSmall) }
        if (state.stats.count == 0) Text(stringResource(R.string.no_reviews), color = muted, style = MaterialTheme.typography.bodyLarge)
        else Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(20.dp), Alignment.CenterVertically) {
            Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp)) {
                val said = stringResource(R.string.stars_of_five, average(state.stats.average))
                Text(average(state.stats.average), Modifier.clearAndSetSemantics { contentDescription = said }, ParkyTheme.colors.title, style = dataStyle(44.sp))
                Stars(state.stats.average.roundToInt())
                Text(pluralStringResource(R.plurals.review_count, state.stats.count, state.stats.count), color = muted, style = MaterialTheme.typography.bodySmall)
            }
            Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) {
                state.stats.stars.all.forEachIndexed { i, count ->
                    val stars = STARS - i
                    val said = pluralStringResource(R.plurals.star_row, stars, stars, count)
                    Row(Modifier.clearAndSetSemantics { contentDescription = said }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                        Text("$stars", color = muted, style = MaterialTheme.typography.bodySmall)
                        Box(Modifier.weight(1f).height(8.dp).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceContainerHigh)) {
                            Box(Modifier.fillMaxWidth(count / state.stats.count.toFloat()).fillMaxHeight().background(MaterialTheme.colorScheme.primary))
                        }
                        Text("$count", color = muted, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
        when {
            !signedIn -> ParkyButton(stringResource(R.string.sign_in_to_review), { open(Login) }, Modifier.fillMaxWidth(), ButtonKind.Secondary)
            state.permission == ReviewPermission.ALLOWED -> ParkyButton(stringResource(R.string.write_review), { open(ReviewForm(movieId)) }, Modifier.fillMaxWidth())
            state.permission == ReviewPermission.NOT_SEEN -> Text(stringResource(R.string.review_not_seen), color = muted, style = MaterialTheme.typography.bodyMedium)
            state.permission == ReviewPermission.DONE -> Text(stringResource(R.string.review_done), color = muted, style = MaterialTheme.typography.bodyMedium)
        }
        HorizontalDivider(Modifier.padding(top = 6.dp), color = MaterialTheme.colorScheme.outlineVariant)
    }
}

@Composable
private fun ReviewItem(review: Review, state: ReviewsState, userId: Int?, mine: Boolean, model: ReviewsViewModel, open: (Route) -> Unit) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val thread = state.threads[review.id]
    val busy = state.busy != null
    var removing by rememberSaveable { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(horizontal = ParkyTheme.margin, vertical = 14.dp), Arrangement.spacedBy(8.dp)) {
        val date = dateWithYear(review.createdAt.atCinema().toLocalDate()).let { if (review.edited) stringResource(R.string.edited, it) else it }
        if (mine) Row(Modifier.fillMaxWidth().clickable(role = Role.Button, enabled = review.movieId != null) { review.movieId?.let { open(MovieDetail(it)) } }, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Poster(assetUrl(review.poster), Modifier.width(44.dp))
            Column(Modifier.weight(1f)) {
                Text(review.movie.orEmpty(), color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleSmall)
                Text(date, color = muted, style = MaterialTheme.typography.bodySmall)
            }
        } else Column {
            Text(review.author ?: stringResource(R.string.someone), color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleSmall)
            Text(date, color = muted, style = MaterialTheme.typography.bodySmall)
        }
        review.rating?.let { val said = stringResource(R.string.stars_of_five, "$it"); Stars(it, Modifier.clearAndSetSemantics { contentDescription = said }) }
        Text(review.title, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
        Text(review.text, style = MaterialTheme.typography.bodyLarge)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            val react = { reaction: Reaction -> if (userId == null) open(Login) else model.react(review, reaction) }
            ReactionButton(ParkyIcon.ThumbUp, R.plurals.like_count, review.likes, review.reaction == Reaction.LIKE, !busy) { react(Reaction.LIKE) }
            ReactionButton(ParkyIcon.ThumbDown, R.plurals.dislike_count, review.dislikes, review.reaction == Reaction.DISLIKE, !busy) { react(Reaction.DISLIKE) }
            ParkyTextButton(
                when {
                    thread != null -> stringResource(R.string.hide_replies)
                    review.replies > 0 -> pluralStringResource(R.plurals.reply_count, review.replies, review.replies)
                    else -> stringResource(R.string.reply)
                },
                { if (userId == null && review.replies == 0) open(Login) else model.toggle(review) },
            )
        }
        val edit = stringResource(R.string.edit_named, review.title)
        val delete = stringResource(R.string.delete_named, review.title)
        if (review.authorId == userId) FlowRow(Modifier.offset(x = (-12).dp)) {
            review.movieId?.let { movie -> ParkyTextButton(stringResource(R.string.edit), { open(ReviewForm(movie, review.id, review.rating ?: 0, review.title, review.text)) }, Modifier.semantics { contentDescription = edit }, !busy) }
            ParkyTextButton(stringResource(R.string.delete), { removing = true }, Modifier.semantics { contentDescription = delete }, !busy)
        }
        state.problem?.takeIf { it.first == review.id }?.let { Notice(it.second.resolve(), kind = NoticeKind.Error) }
        thread?.let { Thread(review, it, userId, busy, model, open) }
    }
    HorizontalDivider(Modifier.padding(horizontal = ParkyTheme.margin), color = MaterialTheme.colorScheme.outlineVariant)
    if (removing) Removing(R.string.remove_review_title, stringResource(R.string.remove_review_text), { removing = false }) { model.remove(review) }
}

@Composable
private fun Removing(@StringRes title: Int, text: String, onClose: () -> Unit, onRemove: () -> Unit) = AlertDialog(
    onDismissRequest = onClose,
    title = { Text(stringResource(title)) },
    text = { Text(text) },
    confirmButton = { ParkyTextButton(stringResource(R.string.delete), { onClose(); onRemove() }) },
    dismissButton = { ParkyTextButton(stringResource(R.string.cancel), onClose) },
)

/** La propia queda rellena, además de cambiar de color */
@Composable
private fun ReactionButton(icon: ParkyIcon, @PluralsRes label: Int, count: Int, on: Boolean, enabled: Boolean, onClick: () -> Unit) {
    val scheme = MaterialTheme.colorScheme
    val said = pluralStringResource(label, count, count)
    val color = if (on) scheme.onPrimary else scheme.onSurface
    Row(
        Modifier.clip(MaterialTheme.shapes.small).background(if (on) scheme.primary else scheme.surfaceContainer).toggleable(on, enabled, Role.Checkbox) { onClick() }
            .clearAndSetSemantics { contentDescription = said; selected = on; role = Role.Button; if (!enabled) disabled(); onClick { onClick(); true } }
            .heightIn(min = 48.dp).padding(horizontal = 14.dp),
        Arrangement.spacedBy(8.dp),
        Alignment.CenterVertically,
    ) {
        ParkyIcon(icon, Modifier.size(20.dp), tint = color)
        Text("$count", color = color, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
private fun Thread(review: Review, thread: ReviewThread, userId: Int?, busy: Boolean, model: ReviewsViewModel, open: (Route) -> Unit) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    var removing by remember { mutableStateOf<Reply?>(null) }
    Column(Modifier.fillMaxWidth().padding(start = 16.dp), Arrangement.spacedBy(12.dp)) {
        if (!thread.loaded) Skeleton(Modifier.fillMaxWidth().height(56.dp).loadingRegion(stringResource(R.string.loading)))
        for (reply in thread.replies) Column {
            Text(reply.author ?: stringResource(R.string.someone), color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleSmall)
            Text(dateWithYear(reply.createdAt.atCinema().toLocalDate()), color = muted, style = MaterialTheme.typography.bodySmall)
            Text(reply.text, Modifier.padding(top = 4.dp), style = MaterialTheme.typography.bodyMedium)
            if (reply.authorId == userId) ParkyTextButton(stringResource(R.string.delete_reply), { removing = reply }, Modifier.offset(x = (-12).dp), !busy)
        }
        if (thread.hasMore) ParkyTextButton(stringResource(R.string.load_more), { model.moreReplies(review) }, enabled = !busy)
        when {
            !thread.loaded -> Unit
            userId == null -> ParkyTextButton(stringResource(R.string.sign_in_to_reply), { open(Login) }, Modifier.offset(x = (-12).dp))
            else -> {
                ParkyField(thread.text, { model.write(review, it) }, stringResource(R.string.your_reply), Modifier.fillMaxWidth(), capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Default, singleLine = false, minLines = 2)
                ParkyButton(stringResource(R.string.send_reply), { model.reply(review) }, kind = ButtonKind.Secondary, enabled = !busy || thread.busy, busy = thread.busy, busyLabel = stringResource(R.string.working))
            }
        }
    }
    removing?.let { reply -> Removing(R.string.remove_reply_title, reply.text, { removing = null }) { model.removeReply(review, reply) } }
}

@Composable
fun ReviewFormScreen(form: ReviewForm, onBack: () -> Unit) {
    val model = hiltViewModel<ReviewFormViewModel, ReviewFormViewModel.Factory> { it.create(form) }
    val state by model.state.collectAsStateWithLifecycle()
    val focus = rememberFormFocus(state, ReviewFormViewModel.TITLE, ReviewFormViewModel.TEXT)
    LaunchedEffect(state.done) { if (state.done) onBack() }
    FormPage(stringResource(if (form.reviewId == null) R.string.write_review else R.string.edit_review), onBack) {
        FormFailure(state.failure)
        StarPicker(state[ReviewFormViewModel.RATING].toIntOrNull() ?: 0, state.errors[ReviewFormViewModel.RATING]?.resolve()) { model.set(ReviewFormViewModel.RATING, "$it") }
        model.Field(state, ReviewFormViewModel.TITLE, stringResource(R.string.review_title), focus, capitalization = KeyboardCapitalization.Sentences, maxLength = 200)
        model.Field(state, ReviewFormViewModel.TEXT, stringResource(R.string.review_text), focus, capitalization = KeyboardCapitalization.Sentences, minLines = 4, maxLength = 2000, help = stringResource(R.string.review_text_help))
        ParkyButton(stringResource(if (form.reviewId == null) R.string.publish else R.string.save_changes), model::send, Modifier.fillMaxWidth(), busy = state.busy, busyLabel = stringResource(R.string.working))
    }
}

@Composable
private fun StarPicker(rating: Int, error: String?, onPick: (Int) -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        SectionTitle(stringResource(R.string.your_rating))
        Row(Modifier.selectableGroup().offset(x = (-8).dp)) {
            for (i in 1..STARS) {
                val said = pluralStringResource(R.plurals.pick_stars, i, i)
                Box(Modifier.size(52.dp).clip(CircleShape).selectable(i == rating, role = Role.RadioButton) { onPick(i) }.semantics { contentDescription = said }, Alignment.Center) {
                    ParkyIcon(if (i <= rating) ParkyIcon.StarFull else ParkyIcon.Star, Modifier.size(34.dp), tint = MaterialTheme.colorScheme.primary)
                }
            }
        }
        error?.let { Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
    }
}
