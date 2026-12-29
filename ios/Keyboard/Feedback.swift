import AudioToolbox
import UIKit

/// The vibration and the sounds of the keys. iOS allows both only with Full Access.
@MainActor
final class Feedback {
    private static let styles: [String: UIImpactFeedbackGenerator.FeedbackStyle] = ["light": .light, "medium": .medium, "strong": .heavy]
    /// The sounds of the iOS keyboard, which are silent when the phone is.
    private static let sounds: [String: SystemSoundID] = ["letter": 1104, "delete": 1155, "other": 1156]
    private var generator: (strength: String, impact: UIImpactFeedbackGenerator)?

    func vibrate(_ strength: String) {
        if generator?.strength != strength {
            guard let style = Self.styles[strength] else { preconditionFailure("\(strength) is no vibration") }
            generator = (strength, UIImpactFeedbackGenerator(style: style))
        }
        generator?.impact.impactOccurred()
        // Keeps the motor awake for the next key.
        generator?.impact.prepare()
    }

    func click(_ sound: String) {
        guard let number = Self.sounds[sound] else { preconditionFailure("\(sound) is no sound") }
        AudioServicesPlaySystemSound(number)
    }
}
