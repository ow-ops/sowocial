import RenderHTML, {
  defaultHTMLElementModels,
  HTMLContentModel,
  type CustomMixedRenderer,
  type CustomRendererProps,
  type MixedStyleRecord,
  type TBlock,
} from '@native-html/render';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { createContext, use, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { ThemedText, useTextStyle, type ThemedTextProps } from '@/components/themed-text';
import { ColumnWidth, Fonts, Spacing } from '@/constants/theme';
import { useColumn } from '@/hooks/use-column';
import { useOpenUrl } from '@/hooks/use-open-url';
import { useTagHref } from '@/hooks/use-tag-href';
import { useTheme } from '@/hooks/use-theme';
import type { RichContent, Segment } from '@/model/content';
import { useAccountHref, useOpenAccount } from '@/hooks/use-open-account';
import type { Emoji, Hashtag, Mention } from '@/model/post';
import { EMOJI_SIZE, emojifyHtml, SHORTCODE } from '@/utils/emoji';
import { isWebUrl } from '@/utils/links';
import { renderMarkdown } from '@/utils/markdown';
import { webLink } from '@/utils/web-link';

const customHTMLElementModels = {
  img: defaultHTMLElementModels.img.extend({ contentModel: HTMLContentModel.mixed }),
};

// Wide custom emoji keep their shape, so the box takes the image's ratio once it loads.
function InlineEmoji({ url, size, label }: { url: string; size: number; label?: string }) {
  // Kept with its URL, since a recycled row may hold the ratio of another emoji.
  const [loaded, setLoaded] = useState<{ url: string; ratio: number }>();
  const ratio = loaded?.url === url ? loaded.ratio : 1;
  return (
    <Image
      source={url}
      recyclingKey={url}
      cachePolicy="memory-disk"
      accessibilityLabel={label}
      contentFit="contain"
      onLoad={({ source }) => source.height > 0 && setLoaded({ url, ratio: source.width / source.height })}
      style={inlineEmoji(size, ratio)}
    />
  );
}

// Custom emoji arrive as <img alt=":shortcode:">; expo-image caches them to disk unlike the default RN Image.
function EmojiImage({ tnode }: CustomRendererProps<TBlock>) {
  const { src, alt, width } = tnode.attributes;
  if (!src) return null;
  return <InlineEmoji url={src} size={Number(width) || EMOJI_SIZE} label={alt} />;
}

type LinkProps = ReturnType<typeof webLink>;

const LinkContext = createContext<(href: string, className?: string) => Partial<LinkProps>>(() => ({}));

const hoverUnderline = Platform.OS === 'web' ? { dataSet: { postLink: '' } } : {};
const HoverStyle = () =>
  Platform.OS === 'web' ? (
    <style href="sowocial-post-links" precedence="default">
      {'[data-post-link]:hover { text-decoration-line: underline; }'}
    </style>
  ) : null;

const Anchor: CustomMixedRenderer = function Anchor({ TDefaultRenderer, ...props }) {
  const link = use(LinkContext);
  const { href, class: className } = props.tnode.attributes;
  if (!href) return <TDefaultRenderer {...props} />;
  const { onPress, ...attrs } = link(href, className);
  return (
    <TDefaultRenderer
      {...props}
      onPress={onPress}
      textProps={{ ...props.textProps, ...attrs, ...hoverUnderline }}
      viewProps={{ ...props.viewProps, ...attrs }}
    />
  );
};

const renderers = { img: EmojiImage, a: Anchor };

// Android sits an inline image on the text baseline, so it rides above the capitals; this centres it on them.
// expo-image's empty wrapper div makes web hang the emoji below the line.
const inlineEmoji = (size: number, ratio: number) => {
  const box = { width: size * ratio, height: size };
  if (Platform.OS === 'android') return { ...box, transform: [{ translateY: Math.round(size * 0.2) }] };
  if (Platform.OS === 'web') return { ...box, verticalAlign: 'middle' as const };
  return box;
};

const NO_EMOJIS: Emoji[] = [];

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const KNOWN_ENTITY = /&(amp|lt|gt|quot|#39);/g;

// Plain <p>/<br> posts render as native Text, far cheaper than the HTML renderer.
function plainParagraphs(html: string, hasEmojis: boolean) {
  const stripped = html.replace(/<\/?p>|<br\s*\/?>/g, '').replace(KNOWN_ENTITY, '');
  if (/[<&]/.test(stripped)) return null;
  if (hasEmojis && html.search(SHORTCODE) !== -1) return null;
  const paragraphs = html
    .replace(/^<p>|<\/p>$/g, '')
    .split('</p><p>')
    .map((p) =>
      p
        .replace(/\s+/g, ' ')
        .replace(/ ?<br\s*\/?> ?/g, '\n')
        .replace(KNOWN_ENTITY, (e) => ENTITIES[e])
        .trim(),
    )
    .filter(Boolean);
  return paragraphs;
}

type Props = {
  content: RichContent;
  mentions?: Mention[];
  tags?: Hashtag[];
  // The account the post was loaded as, so its mentions and tags open as that account.
  account?: string;
  size?: 'regular' | 'large';
  muted?: boolean;
  compact?: boolean;
  selectable?: boolean;
};

export function StatusContent({
  content,
  mentions = [],
  tags = [],
  account,
  size = 'regular',
  muted = false,
  compact = false,
  selectable: selectableProp = false,
}: Props) {
  // Native keeps timeline text unselectable so long-press reaches the card; web has no such conflict.
  const selectable = selectableProp || Platform.OS === 'web';
  const theme = useTheme();
  const router = useRouter();
  const openAccount = useOpenAccount();
  const accountHref = useAccountHref();
  const tagHref = useTagHref();
  const openUrl = useOpenUrl();
  const { width } = useColumn();
  const lead = useTextStyle('lead');
  const body = useTextStyle('body');

  const tagsStyles = useMemo<MixedStyleRecord>(
    () => ({
      p: { marginTop: 0, marginBottom: compact ? 0 : Spacing.two },
      a: { color: theme.primary, textDecorationLine: 'none' },
      code: { fontFamily: Fonts.mono, backgroundColor: theme.surface },
    }),
    [theme.primary, theme.surface, compact],
  );
  const baseStyle = useMemo(
    () =>
      size === 'large'
        ? { color: theme.heading, ...lead }
        : { color: muted ? theme.muted : theme.text, ...body },
    [size, muted, theme.heading, theme.muted, theme.text, lead, body],
  );
  const raw = content.kind === 'html' ? content.html : '';
  // Android cannot extend a selection from one Text into the next, so selectable paragraphs share one.
  const merged = selectableProp && Platform.OS === 'android';
  const html = useMemo(() => {
    const rendered = renderMarkdown(raw);
    return merged ? rendered.replaceAll('</p><p>', '<br><br>') : rendered;
  }, [raw, merged]);
  const emojis = content.kind === 'html' ? content.emojis : NO_EMOJIS;
  const source = useMemo(() => ({ html: emojifyHtml(html, emojis) }), [html, emojis]);
  const plain = useMemo(
    () => (content.kind === 'html' ? plainParagraphs(html, emojis.length > 0) : null),
    [content.kind, html, emojis],
  );

  // Points mentions and hashtags at their in-app pages, so the href matches where a click goes.
  const linkFor = (href: string, className = '') => {
    const mention = mentions.find((m) => m.url === href);
    if (mention) return webLink(accountHref(mention.id, account), () => openAccount(mention.id, account));

    const tag =
      tags.find((t) => t.url.toLowerCase() === href.toLowerCase())?.name ??
      (className.includes('hashtag') ? href.match(/\/tags?\/([^/?#]+)$/i)?.[1] : undefined);
    if (tag) {
      const path = tagHref(decodeURIComponent(tag), account);
      return webLink(path, () => router.push(path));
    }

    // Relative paths and other schemes never opened, so they get no href.
    return isWebUrl(href) ? webLink(href, () => openUrl(href, className.includes('mention'))) : {};
  };

  const textProps = useMemo(() => ({ selectable }), [selectable]);

  if (content.kind === 'segments') {
    if (content.segments.length === 0) return null;
    return (
      <SegmentsText
        segments={content.segments}
        style={[baseStyle, { marginBottom: compact ? 0 : Spacing.two }]}
        selectable={selectable}
        linkFor={(segment) => {
          if (segment.type === 'mention') {
            const id = segment.id;
            if (id) return webLink(accountHref(id, account), () => openAccount(id, account));
            const url = segment.url;
            return url && isWebUrl(url) ? webLink(url, () => openUrl(url, true)) : {};
          }
          if (segment.type === 'tag') {
            const href = tagHref(segment.name, account);
            return webLink(href, () => router.push(href));
          }
          return isWebUrl(segment.url) ? webLink(segment.url, () => openUrl(segment.url)) : {};
        }}
      />
    );
  }

  if (plain) {
    if (plain.length === 0) return null;
    return (
      <View>
        {plain.map((text, i) => (
          <ThemedText key={i} selectable={selectable} style={[baseStyle, { marginBottom: compact ? 0 : Spacing.two }]}>
            {text}
          </ThemedText>
        ))}
      </View>
    );
  }

  return (
    <LinkContext value={linkFor}>
      <HoverStyle />
      <RenderHTML
        source={source}
        contentWidth={Math.min(width, ColumnWidth) - Spacing.three * 2}
        baseStyle={baseStyle}
        tagsStyles={tagsStyles}
        customHTMLElementModels={customHTMLElementModels}
        renderers={renderers}
        defaultTextProps={textProps}
      />
    </LinkContext>
  );
}

type LinkSegment = Extract<Segment, { type: 'mention' | 'link' | 'tag' }>;

function SegmentsText({
  segments,
  style,
  selectable,
  linkFor,
}: {
  segments: Segment[];
  style: ThemedTextProps['style'];
  selectable: boolean;
  linkFor: (segment: LinkSegment) => Partial<LinkProps>;
}) {
  const theme = useTheme();
  return (
    <ThemedText style={style} selectable={selectable}>
      <HoverStyle />
      {segments.map((segment, i) => {
        switch (segment.type) {
          case 'text':
            return segment.text;
          case 'break':
            return '\n';
          case 'paragraph':
            return '\n\n';
          case 'emoji':
            return `:${segment.shortcode}:`;
          default:
            return (
              <Text
                key={i}
                accessibilityRole="link"
                {...linkFor(segment)}
                {...hoverUnderline}
                style={{ color: theme.primary }}>
                {segment.text}
              </Text>
            );
        }
      })}
    </ThemedText>
  );
}

export function EmojiText({
  text,
  emojis,
  ...props
}: ThemedTextProps & { text: string; emojis?: Emoji[] }) {
  const byCode = new Map((emojis ?? []).map((e) => [e.shortcode, e.url]));
  const parts = text.split(SHORTCODE);
  const hasEmoji = parts.some((part, i) => i % 2 === 1 && byCode.has(part));
  const typeStyle = useTextStyle(props.type ?? 'body');
  const fontSize = StyleSheet.flatten(props.style)?.fontSize ?? typeStyle.fontSize!;

  return (
    <ThemedText accessibilityLabel={hasEmoji ? text : undefined} {...props}>
      {parts.map((part, i) => {
        // split() with a capture group puts shortcodes at odd indexes.
        const url = i % 2 === 1 ? byCode.get(part) : undefined;
        if (url) {
          return <InlineEmoji key={i} url={url} size={Math.round(fontSize * 1.1)} />;
        }
        return i % 2 === 1 ? `:${part}:` : part;
      })}
    </ThemedText>
  );
}
