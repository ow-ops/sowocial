import { colord, extend } from 'colord';
import mixPlugin from 'colord/plugins/mix';
import { SymbolView } from 'expo-symbols';
import { useRecyclingState } from '@shopify/flash-list';
import { memo, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useModeratedPost } from '@/api/bsky/moderation';
import { useAccountHref, useOpenAccount } from '@/hooks/use-open-account';
import { useOpenUrl } from '@/hooks/use-open-url';
import { Avatar } from '@/components/avatar';
import { FilteredStatus } from '@/components/filtered-status';
import { HoverLink } from '@/components/hover-link';
import { HoverToolbar } from '@/components/hover-toolbar';
import { EditedMarker } from '@/components/edited-marker';
import { LikeBurst, type BurstPoint } from '@/components/like-burst';
import { MenuOpenContext } from '@/components/menu-open';
import { SharedActionBar, useStatusAccessibilityActions, useStatusActions } from '@/components/status-actions';
import { SourceMark } from '@/components/source-mark';
import { StatusBody } from '@/components/status-body';
import { EmojiText } from '@/components/status-content';
import { ThemedText } from '@/components/themed-text';
import { StatusRows, useInStatusRows, useStatusRow } from '@/components/status-rows';
import { levelColor, replyAvatar, replyInset, ThreadLine, ThreadRails, underPostPadding } from '@/components/thread-line';
import { DirectTint, Hairline, Radius, Spacing } from '@/constants/theme';
import { useDoubleTapLike } from '@/hooks/use-double-tap-like';
import { useOpenStatus, useStatusHref } from '@/hooks/use-open-status';
import { usePostView } from '@/hooks/use-post-view';
import { useTheme } from '@/hooks/use-theme';
import { contentToText, firstContentLink } from '@/model/content';
import type { Post } from '@/model/post';
import { statusSummary } from '@/utils/accessibility';
import { shortRelativeTime } from '@/utils/relative-time';
import { replyHandle } from '@/utils/timeline';
import { ReplyParent } from '@/components/reply-parent';
import { useKeyboardFocus } from '@/shortcuts/use-keyboard-focus';
import { usePref } from '@/prefs/store';
import { openInNewTab, webLink } from '@/utils/web-link';

extend([mixPlugin]);


type Props = {
  status: Post;
  lineAbove?: boolean;
  // Thread line from the avatar to the bottom edge; hides the separator.
  lineBelow?: boolean;
  // Reply nesting level in a thread; 0 is a direct reply.
  depth?: number;
  // Thread-page replies only.
  rails?: boolean[];
  repliesBelow?: boolean;
  separator?: boolean;
  // A thread reply that answers a post other than the one above it.
  parent?: Post;
  // Nested under the last post of the author's thread rather than under a reply.
  underPost?: boolean;
  part?: { index: number; total: number };
  preview?: boolean;
  pinned?: boolean;
  showSource?: boolean;
  flat?: boolean;
  // On Home, the followed hashtag that brought the post in.
  followedTag?: string;
};

function StatusCardView({
  status,
  lineAbove = false,
  lineBelow = false,
  depth = 0,
  rails,
  repliesBelow = false,
  separator = true,
  parent,
  underPost = false,
  part,
  preview = false,
  pinned = false,
  showSource = false,
  flat = false,
  followedTag,
}: Props) {
  const { t } = useTranslation();
  const openAccount = useOpenAccount();
  const accountHref = useAccountHref();
  const theme = useTheme();
  const open = useOpenStatus();
  const statusHref = useStatusHref();
  const openUrl = useOpenUrl();
  const [hovered, setHovered] = useRecyclingState(false, [status.key]);
  const [menuOpen, setMenuOpen] = useRecyclingState(false, [status.key]);
  const actions = useStatusActions(status);
  const accessibility = useStatusAccessibilityActions(status, actions);
  const { accountId, density, wide, card: cardColumn, bothNetworks, sourceOf } = useStatusRow();
  const source = showSource || bothNetworks ? sourceOf(status.accountKey) : null;
  const padding = density.padding;
  const view = usePostView(status);
  const { quote, revealed, setRevealed } = view;
  const [burst, setBurst] = useRecyclingState<BurstPoint | null>(null, [status.key]);
  const card = cardColumn && !flat && !preview && !lineAbove && !lineBelow && !rails;
  const direct = status.visibility === 'direct';
  const tinted = usePref('highlightDirect') && direct;
  const background = (base: string) => (tinted ? colord(base).mix(theme.primary, DirectTint).toHex() : base);
  const webWide = wide && Platform.OS === 'web';
  const hoverActions = webWide && !preview;
  const toolbar = hoverActions && (hovered || menuOpen);
  const webLinks = Platform.OS === 'web' && !preview;
  const profileHref = accountHref(status.author.id, status.accountKey);
  const openProfile = () => openAccount(status.author.id, status.accountKey);
  const openPost = () => open(status, `/post/${status.id}`);
  const mediaMaxHeight = webWide || density.capMedia ? density.mediaMaxHeight : undefined;

  const nested = rails !== undefined;
  const avatar = nested ? replyAvatar(depth, density.avatar) : density.avatar;
  const railPadding = underPost ? underPostPadding(padding, density.avatar) : padding;
  const inset = nested ? replyInset(depth, railPadding, density.avatar) : padding;
  const avatarCenter = inset + avatar / 2;

  // Nesting already shows which post it answers; the label stays for screen readers.
  const showParent = (!!parent && !underPost) || (!!status.replyTo && !flat && !preview && !lineAbove);
  const hasWarning = !!status.contentWarning;
  const contentShown = !hasWarning || revealed;
  const link = firstContentLink(status.content);
  const poll = status.poll;
  const canVote = !!poll && !poll.voted && !poll.expired && status.author.id !== accountId;

  const extraActions = [
    { name: 'profile', label: t('status.card.openProfile') },
    ...(hasWarning ? [{ name: 'warning', label: revealed ? t('status.card.hideWarning') : t('status.card.showWarning') }] : []),
    ...(contentShown && status.media.length > 0 ? [{ name: 'media', label: t('status.card.openMedia') }] : []),
    ...(contentShown && canVote ? [{ name: 'vote', label: t('status.card.vote') }] : []),
    ...(contentShown && link ? [{ name: 'link', label: t('status.card.openLink') }] : []),
    ...(contentShown && quote ? [{ name: 'quote', label: t('status.card.openQuote') }] : []),
  ];

  const onAccessibilityAction = (event: { nativeEvent: { actionName: string } }) => {
    switch (event.nativeEvent.actionName) {
      case 'profile':
        return openProfile();
      case 'warning':
        AccessibilityInfo.announceForAccessibility(revealed ? t('status.card.warningHidden') : t('status.card.warningShown'));
        return setRevealed((r) => !r);
      case 'media':
        return open(status, `/media/${status.id}?index=0`);
      case 'vote':
        return open(status, `/post/${status.id}`);
      case 'link':
        return link && openUrl(link);
      case 'quote':
        return quote && open(quote, `/post/${quote.id}`);
      default:
        return accessibility.onAccessibilityAction(event);
    }
  };

  const cardRef = useRef<ComponentRef<typeof Pressable>>(null);
  const keyboard = useKeyboardFocus(status.key, cardRef);
  const onPress = useDoubleTapLike(
    status,
    cardRef,
    openPost,
    (tap) => setBurst((b) => ({ id: (b?.id ?? 0) + 1, ...tap })),
    actions.like,
  );

  const row = (
    <Pressable
      ref={cardRef}
      disabled={preview}
      // Holds other links, so it cannot be an <a>.
      onPress={(event) => openInNewTab(event, statusHref(status)) || onPress(event)}
      // On web a button role renders a <button>, which cannot contain the card's own buttons.
      accessibilityRole={Platform.OS === 'web' ? undefined : 'button'}
      accessibilityLabel={(() => {
        const summary = statusSummary(status, {
          revealed,
          boostedBy: status.repostedBy?.displayName,
          quote,
        });
        const replying = parent && t('status.card.replyingToPost', { acct: parent.author.handle, text: contentToText(parent.content) });
        const full = replying ? `${summary}. ${replying}` : summary;
        const pinnedSummary = pinned ? t('status.card.pinnedSummary', { summary: full }) : full;
        const tagged = followedTag ? `${t('status.card.followedTag', { tag: followedTag })}. ${pinnedSummary}` : pinnedSummary;
        const announced = direct ? `${t('status.hero.mentionedOnly')}. ${tagged}` : tagged;
        return source ? `${source.label}. ${announced}` : announced;
      })()}
      accessibilityHint={preview ? undefined : t('status.card.opensPost')}
      {...(preview
        ? {}
        : {
            accessibilityActions: [...accessibility.accessibilityActions, ...extraActions],
            onAccessibilityAction,
          })}
      onFocus={keyboard.onFocus}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.container,
        { paddingRight: padding, paddingTop: padding, gap: density.gap },
        { backgroundColor: background(theme.page) },
        !card && { borderBottomColor: theme.border },
        { paddingLeft: inset },
        (lineBelow || !separator) && styles.noSeparator,
        preview && { paddingBottom: Spacing.three },
        card
          ? [
              styles.card,
              { backgroundColor: pressed ? theme.page : background(theme.surface), borderColor: hovered ? theme.outline : theme.border },
            ]
          : (pressed || (hoverActions && hovered)) && { backgroundColor: theme.surface },
        keyboard.style,
        // List cells stack in recycling order, so a neighbour could cover the toolbar's top half.
        toolbar && styles.raised,
      ]}>
      {rails && <ThreadRails depth={depth} rails={rails} anchor={padding + avatar / 2} padding={railPadding} avatar={density.avatar} />}
      {lineAbove && <ThreadLine center={avatarCenter} height={padding - Spacing.one} />}
      {lineBelow && <ThreadLine center={avatarCenter} top={padding + avatar + Spacing.one} bottom={0} />}
      {repliesBelow && <ThreadLine center={avatarCenter} top={padding + avatar + Spacing.one} bottom={0} color={levelColor(theme, depth)} />}

      {pinned && (
        <View style={[styles.reblogLine, { paddingLeft: avatar + 12 }]}>
          <SymbolView
            name={{ ios: 'pin.fill', android: 'push_pin', web: 'push_pin' }}
            size={13}
            tintColor={theme.muted}
          />
          <ThemedText type="meta">{t('status.card.pinned')}</ThemedText>
        </View>
      )}

      {status.repostedBy && (
        <View style={[styles.reblogLine, { paddingLeft: avatar + 12 }]}>
          <SymbolView
            name={{ ios: 'arrow.2.squarepath', android: 'repeat', web: 'repeat' }}
            size={13}
            tintColor={theme.muted}
          />
          <Avatar uri={status.repostedBy.avatar} size={16} />
          <EmojiText
            type="meta"
            numberOfLines={1}
            text={t('status.card.boosted', { name: status.repostedBy.displayName })}
            emojis={status.repostedBy.emojis}
          />
        </View>
      )}

      {followedTag && (
        <View style={[styles.reblogLine, { paddingLeft: avatar + 12 }]}>
          <SymbolView name={{ ios: 'number', android: 'tag', web: 'tag' }} size={13} tintColor={theme.muted} />
          <ThemedText type="meta" numberOfLines={1}>
            {t('status.card.followedTag', { tag: followedTag })}
          </ThemedText>
        </View>
      )}

      <View style={styles.row}>
        <Pressable
          disabled={preview}
          style={styles.avatar}
          accessibilityRole="button"
          {...(!preview && webLink(profileHref, openProfile))}
          accessibilityLabel={t('status.card.openAccount', { acct: status.author.handle })}>
          <Avatar uri={status.author.avatar} size={avatar} />
        </Pressable>

        <View style={[styles.body, { gap: density.gap }]}>
          <View style={styles.meta}>
            {webLinks ? (
              <HoverLink href={profileHref} onOpen={openProfile} style={styles.name}>
                {(underline) => (
                  <EmojiText
                    type="name"
                    numberOfLines={1}
                    style={underline}
                    text={status.author.displayName}
                    emojis={status.author.emojis}
                  />
                )}
              </HoverLink>
            ) : (
              <EmojiText
                type="name"
                numberOfLines={1}
                style={styles.name}
                text={status.author.displayName}
                emojis={status.author.emojis}
              />
            )}
            {webLinks ? (
              // The wrapper keeps the handle's share of the row; only the text itself is the link.
              <View style={styles.handle}>
                <HoverLink href={profileHref} onOpen={openProfile} style={styles.handleLink}>
                  {(underline) => (
                    <ThemedText type="meta" numberOfLines={1} style={underline}>
                      @{status.author.handle}
                    </ThemedText>
                  )}
                </HoverLink>
              </View>
            ) : (
              <ThemedText type="meta" numberOfLines={1} style={styles.handle}>
                @{status.author.handle}
              </ThemedText>
            )}
            {webLinks ? (
              <HoverLink href={statusHref(status)} onOpen={openPost}>
                {(underline) => <ThemedText type="meta" style={underline}>{shortRelativeTime(status.createdAt)}</ThemedText>}
              </HoverLink>
            ) : (
              <ThemedText type="meta">{shortRelativeTime(status.createdAt)}</ThemedText>
            )}
            {direct && (
              <SymbolView
                name={{ ios: 'at', android: 'alternate_email', web: 'alternate_email' }}
                size={13}
                tintColor={theme.muted}
                style={styles.metaIcon}
              />
            )}
            {part && (
              <ThemedText type="meta" accessibilityLabel={t('status.card.threadPart', part)}>
                · {part.index}/{part.total}
              </ThemedText>
            )}
            {source && <SourceMark source={source} />}
            <EditedMarker status={status} />
          </View>

          {showParent && <ReplyParent status={status} parent={parent} fallback={replyHandle(status)} />}

          <StatusBody status={status} view={view} mediaMaxHeight={mediaMaxHeight} />

          {!preview && !hoverActions && <SharedActionBar status={status} actions={actions} />}
        </View>
      </View>

      {burst && <LikeBurst key={burst.id} {...burst} />}

      {toolbar && (
        <HoverToolbar style={styles.toolbar}>
          <MenuOpenContext value={setMenuOpen}>
            <SharedActionBar status={status} actions={actions} compact />
          </MenuOpenContext>
        </HoverToolbar>
      )}
    </Pressable>
  );

  return card ? <View style={styles.cardGap}>{row}</View> : row;
}

export const StatusCard = memo(function StatusCard(props: Props) {
  const status = useModeratedPost(props.status);
  const row = (
    <FilteredStatus status={status}>
      <StatusCardView {...props} status={status} />
    </FilteredStatus>
  );
  return useInStatusRows() ? row : <StatusRows>{row}</StatusRows>;
});

const styles = StyleSheet.create({
  container: {
    paddingBottom: Spacing.one,
    borderBottomWidth: Hairline,
  },
  noSeparator: {
    borderBottomWidth: 0,
  },
  card: {
    borderWidth: Hairline,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    paddingBottom: Spacing.two,
  },
  cardGap: {
    paddingBottom: Spacing.two,
  },
  reblogLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.oneHalf,
  },
  // The row stretches its children, which would make the whole left column open the profile.
  avatar: {
    alignSelf: 'flex-start',
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.one,
  },
  // Icons have no text baseline, so they centre on the row instead of sitting at its top.
  metaIcon: {
    alignSelf: 'center',
  },
  name: {
    flexShrink: 1,
  },
  handle: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  handleLink: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  body: {
    flex: 1,
  },
  raised: {
    zIndex: 1,
  },
  toolbar: {
    right: Spacing.two,
  },
});
