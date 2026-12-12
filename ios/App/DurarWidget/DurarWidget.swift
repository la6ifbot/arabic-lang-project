// Durar's widget: the Pearl of the Day, one Arabic word a day, quietly (the owner, 10 Dec 2026: "a word
// everyday in a minimalistic way and very mindfull ... with aviable sizes as like standards").
//
// Home Screen: small (the word and how to say it), medium (with its meaning, and a sentence that uses it)
// and large (larger, with room to breathe). Lock Screen: a line (the word and its meaning) and inline beside the date.
//
// The day's word comes from widget-words.json, made by scripts/ios-widget.mjs at every iOS build with the
// same schedule as the site and the email (shared/pearlOfTheDay.ts): days start at midnight in Amsterdam.

import SwiftUI
import WidgetKit

// MARK: - The day's word

struct DayWord {
    let ar: String
    let translit: String
    let meaning: String
    let sentence: String
    let translation: String
    /// The word's address: a tap on the widget opens it in the app (src/lib/appLinks.ts).
    var slug: String? = nil

    /// durar://word/<slug>, the app's link to this word.
    var link: URL? { slug.flatMap { URL(string: "durar://word/\($0)") } }

    static let sample = DayWord(
        ar: "دُرَّة",
        translit: "durrah",
        meaning: "a large, flawless pearl",
        sentence: "هذه القصيدة درة الديوان.",
        translation: "This poem is the pearl of the whole collection.",
        slug: "durrah"
    )
}

/// The schedule: from `start` (an Amsterdam date), day i shows words[days[i]].
private struct Schedule: Decodable {
    let start: String
    let days: [Int]
    let words: [[String]]

    static let shared: Schedule? = {
        guard let url = Bundle.main.url(forResource: "widget-words", withExtension: "json"),
              let data = try? Data(contentsOf: url)
        else { return nil }
        return try? JSONDecoder().decode(Schedule.self, from: data)
    }()

    static let amsterdam: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Amsterdam") ?? .current
        return calendar
    }()

    /// The word for the Amsterdam day that `date` falls in (past the list's end it starts again).
    func word(on date: Date) -> DayWord? {
        let parts = start.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3, !days.isEmpty,
              let first = Schedule.amsterdam.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
        else { return nil }
        let today = Schedule.amsterdam.startOfDay(for: date)
        let n = Schedule.amsterdam.dateComponents([.day], from: first, to: today).day ?? 0
        let i = days[((n % days.count) + days.count) % days.count]
        guard words.indices.contains(i), words[i].count >= 5 else { return nil }
        let w = words[i]
        return DayWord(ar: w[0], translit: w[1], meaning: w[2], sentence: w[3], translation: w[4], slug: w.count > 5 ? w[5] : nil)
    }
}

struct DayEntry: TimelineEntry {
    let date: Date
    let word: DayWord
}

struct DayProvider: TimelineProvider {
    private func entry(at date: Date) -> DayEntry {
        DayEntry(date: date, word: Schedule.shared?.word(on: date) ?? .sample)
    }

    func placeholder(in context: Context) -> DayEntry {
        DayEntry(date: Date(), word: .sample)
    }

    func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
        completion(entry(at: Date()))
    }

    /// Today, then each of the next week's midnights in Amsterdam: the word changes as the day does.
    func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
        let now = Date()
        var entries = [entry(at: now)]
        var midnight = Schedule.amsterdam.startOfDay(for: now)
        for _ in 0..<7 {
            guard let next = Schedule.amsterdam.date(byAdding: .day, value: 1, to: midnight) else { break }
            midnight = next
            entries.append(entry(at: midnight))
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

// MARK: - Look

private enum Look {
    /// The deep sea of the app, darkest below.
    static let top = Color(red: 0.05, green: 0.19, blue: 0.23)
    static let bottom = Color(red: 0.01, green: 0.07, blue: 0.10)
    static let ink = Color(red: 0.95, green: 0.93, blue: 0.88)
    static let soft = Color(red: 0.66, green: 0.79, blue: 0.80)
    static let faint = Color(red: 0.66, green: 0.79, blue: 0.80).opacity(0.55)

    static func arabic(_ size: CGFloat) -> Font { .custom("NotoNaskhArabic-Regular", size: size) }
    static func serif(_ size: CGFloat) -> Font { .system(size: size, design: .serif) }
}

/// The small pearl at the head of the widget, lit from the upper left like the app's.
private struct Pearl: View {
    var size: CGFloat = 8
    var body: some View {
        Circle()
            .fill(RadialGradient(colors: [.white, Color(red: 0.62, green: 0.78, blue: 0.80)], center: UnitPoint(x: 0.36, y: 0.3), startRadius: 0, endRadius: size * 0.7))
            .frame(width: size, height: size)
            .shadow(color: Color(red: 0.63, green: 0.9, blue: 0.9).opacity(0.5), radius: size * 0.6)
    }
}

private struct ArabicWord: View {
    let text: String
    let size: CGFloat
    var body: some View {
        Text(text)
            .font(Look.arabic(size))
            .foregroundStyle(Look.ink)
            .lineLimit(1)
            .minimumScaleFactor(0.45)
            .environment(\.layoutDirection, .rightToLeft)
    }
}

// MARK: - Sizes

struct DurarWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: DayEntry

    var body: some View {
        switch family {
        case .systemSmall: small
        case .systemMedium: medium
        case .systemLarge: large
        case .accessoryRectangular: rectangular
        case .accessoryInline: inline
        default: small
        }
    }

    private var word: DayWord { entry.word }

    private var small: some View {
        VStack(spacing: 6) {
            Pearl(size: 7)
            Spacer(minLength: 0)
            ArabicWord(text: word.ar, size: 38)
            Text(word.translit)
                .font(Look.serif(14)).italic()
                .foregroundStyle(Look.soft)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// The word and its meaning above, and under a hairline the sentence that uses it with its translation
    /// (the owner, 12 Dec 2026: "I want this size of widget to also include the sentence"). Long sentences
    /// take two lines and shrink a little; the sentence gets its room first.
    private var medium: some View {
        VStack(spacing: 0) {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 5) {
                        Pearl(size: 5)
                        Text("PEARL OF THE DAY")
                            .font(.system(size: 8, weight: .medium))
                            .tracking(1.3)
                            .foregroundStyle(Look.faint)
                    }
                    .padding(.bottom, 3)
                    Text(word.translit)
                        .font(Look.serif(13)).italic()
                        .foregroundStyle(Look.soft)
                        .lineLimit(1)
                    Text(word.meaning)
                        .font(Look.serif(14))
                        .foregroundStyle(Look.ink)
                        .lineLimit(2)
                        .minimumScaleFactor(0.75)
                }
                Spacer(minLength: 0)
                ArabicWord(text: word.ar, size: 38)
                    .frame(maxWidth: 140, alignment: .trailing)
            }
            Spacer(minLength: 4)
            Rectangle()
                .fill(Look.faint)
                .frame(width: 28, height: 0.5)
            Spacer(minLength: 4)
            Text(word.sentence)
                .font(Look.arabic(15))
                .foregroundStyle(Look.ink)
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.75)
                .environment(\.layoutDirection, .rightToLeft)
                .layoutPriority(1)
            Text(word.translation)
                .font(Look.serif(11)).italic()
                .foregroundStyle(Look.soft)
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
                .padding(.top, 2)
                .layoutPriority(1)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var large: some View {
        VStack(spacing: 8) {
            HStack(spacing: 6) {
                Pearl(size: 7)
                Text("دُرَّةُ اليَوْم")
                    .font(Look.arabic(13))
                    .foregroundStyle(Look.faint)
                Text("· Pearl of the Day")
                    .font(Look.serif(12)).italic()
                    .foregroundStyle(Look.faint)
            }
            Spacer(minLength: 0)
            ArabicWord(text: word.ar, size: 62)
            Text(word.translit)
                .font(Look.serif(18)).italic()
                .foregroundStyle(Look.soft)
                .lineLimit(1)
            Text(word.meaning)
                .font(Look.serif(16))
                .foregroundStyle(Look.ink)
                .multilineTextAlignment(.center)
                .lineLimit(2)
            Spacer(minLength: 0)
            Rectangle()
                .fill(Look.faint)
                .frame(width: 36, height: 0.5)
            Text(word.sentence)
                .font(Look.arabic(19))
                .foregroundStyle(Look.ink)
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
                .environment(\.layoutDirection, .rightToLeft)
            Text(word.translation)
                .font(Look.serif(13)).italic()
                .foregroundStyle(Look.soft)
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.85)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(word.ar)
                .font(Look.arabic(20))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text(word.meaning)
                .font(.system(size: 13))
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var inline: some View {
        Text("\(word.ar) · \(word.meaning)")
    }
}

// MARK: - The widget

@main
struct DurarWidget: Widget {
    let kind = "DurarPearlOfTheDay"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: DayProvider()) { entry in
            // A tap opens this word in the app, not just the app (the owner, 11 Dec 2026).
            DurarWidgetView(entry: entry)
                .widgetURL(entry.word.link)
                .containerBackground(for: .widget) { Background() }
        }
        .configurationDisplayName("Pearl of the Day")
        .description("One Arabic word each day, with what it means.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline])
    }
}

/// The deep sea on the Home Screen; nothing on the Lock Screen, where iOS draws its own.
private struct Background: View {
    @Environment(\.widgetFamily) private var family
    var body: some View {
        switch family {
        case .accessoryRectangular, .accessoryInline, .accessoryCircular:
            Color.clear
        default:
            ZStack {
                LinearGradient(colors: [Look.top, Look.bottom], startPoint: .top, endPoint: .bottom)
                RadialGradient(colors: [Color(red: 0.5, green: 0.84, blue: 0.84).opacity(0.14), .clear], center: UnitPoint(x: 0.5, y: 0.0), startRadius: 0, endRadius: 220)
            }
        }
    }
}
