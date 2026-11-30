"""Rally illustrations: 600x450 clay scenes. ASCII only."""
import json
from clay import *

OUT = os.path.join(ASSETS, "illustrations")


def decor(pts):
    cols = ["#FF6F59", "#5FD0C4", "#0F9D8F", "#FF8A75"]
    return "".join(at(x, y, o_sparkle(cols[i % 4], q, 0.9)) for i, (x, y, q) in enumerate(pts))


def dots(pts):
    return "".join('<circle cx="%s" cy="%s" r="%s" fill="#C5ECE7"/>' % p for p in pts)


def s_no_games(d):
    return [at(300, 222, o_map(d), 1.3), at(352, 150, o_pin(d), 0.72), ground(222, 318, 46),
            at(222, 282, o_shuttle(d), 0.26, -28), decor([(120, 120, 14), (478, 300, 12)])]


def s_no_bookings(d):
    return [ground(292, 345, 120), at(285, 222, o_calendar(d, False), 1.28), ground(418, 338, 40),
            at(416, 300, o_shuttle(d), 0.27, 62), decor([(130, 130, 14), (470, 120, 16)])]


def s_no_courts(d):
    return [at(290, 245, o_court(d), 1.35), at(418, 148, o_clock(d, "#FF6F59"), 0.78), decor([(120, 130, 14), (480, 330, 12)])]


def s_no_results(d):
    return [ground(300, 352, 110), at(286, 200, '<g opacity="0.45">%s</g>' % o_shuttle(d), 0.17, 30),
            at(304, 220, o_magnifier(d), 1.35), decor([(128, 140, 14), (468, 128, 16), (150, 320, 10)])]


def s_no_notifications(d):
    z = stroke("M -14 -12 h 28 l -28 24 h 28", "#5FD0C4", 7)
    return [ground(300, 350, 100), at(300, 220, o_bell(d), 1.3, -8), at(424, 150, z, 1.0), at(462, 108, z, 0.65),
            decor([(130, 150, 14), (160, 320, 10)])]


def s_no_players(d):
    return [ground(300, 345, 170), at(226, 240, o_person(d, "#0F9D8F"), 1.05), at(374, 240, o_ghost_person(), 1.05),
            at(440, 150, o_plus(d, "#FF6F59"), 0.9), decor([(120, 140, 14), (300, 110, 12)])]


def s_pay_failed(d):
    return [ground(292, 350, 150), at(290, 232, o_card(d), 1.32, -8), at(420, 150, o_cross(d), 0.8), decor([(125, 140, 14), (470, 320, 12)])]


def s_slot_taken(d):
    return [at(290, 250, o_court(d), 1.35), at(292, 232, o_person(d, "#FF6F59"), 0.72), at(424, 150, o_lock(d, "#086B62"), 0.72),
            decor([(120, 130, 14), (476, 330, 12)])]


def s_offline(d):
    return [ground(300, 345, 140), at(300, 215, o_cloud(d), 1.75), at(302, 222, o_wifi("#5FD0C4", "#FF6F59"), 0.72),
            decor([(118, 140, 14), (482, 150, 14)])]


def s_generic(d):
    return [ground(268, 345, 120), at(300, 300, o_net(d, 250, 70)), at(262, 205, o_shuttle(d), 0.36, 158),
            at(420, 160, o_warning(d), 0.92), decor([(128, 130, 14), (470, 320, 12)])]


def s_location_off(d):
    return [at(300, 232, o_map(d), 1.3), at(300, 178, o_pin(d, "#64748B"), 0.85), at(352, 238, o_cross(d), 0.5),
            decor([(118, 120, 14), (485, 330, 12)])]


def s_session(d):
    return [ground(270, 368, 90), at(270, 222, o_phone(d, at(0, -4, o_lock(d), 0.62)), 1.08), at(398, 150, o_clock(d), 0.72),
            decor([(125, 130, 14), (440, 310, 14)])]


def s_booked(d):
    return [ground(292, 352, 160), at(290, 240, o_ticket(d), 1.32, -6), at(424, 150, o_check(d, "#FF6F59"), 0.82),
            decor([(120, 130, 16), (480, 300, 14), (170, 330, 10), (330, 100, 12), (500, 200, 9)])]


def s_game_created(d):
    return [at(300, 268, o_court(d), 1.3), at(236, 196, o_racket(d, "#FF6F59"), 0.72, -24), at(364, 196, o_racket(d, "#086B62", "#FF6F59"), 0.72, 24),
            at(300, 100, o_shuttle(d), 0.17, 12), decor([(120, 150, 14), (482, 150, 14)])]


def s_rating(d):
    return [ground(300, 330, 170), at(196, 232, o_star(d, "#FF8A75"), 0.84, -10), at(404, 232, o_star(d, "#FF8A75"), 0.84, 10),
            at(300, 200, o_star(d), 1.2), decor([(120, 130, 14), (480, 130, 14), (300, 345, 10)])]


def s_refund(d):
    return [ground(280, 352, 150), at(272, 242, o_card(d), 1.22, -6), at(416, 160, o_refresh("#0F9D8F", 74, 12)),
            at(416, 160, o_coin(d), 0.95), decor([(120, 130, 14), (480, 320, 12)])]


def s_find(d):
    inner = ('<rect x="-44" y="-84" width="88" height="96" rx="14" fill="#C5ECE7"/>'
             + stroke("M -44 -40 L 44 -10", "#FFFFFF", 9) + stroke("M -8 -84 L 6 12", "#FFFFFF", 8)
             + at(4, -44, o_pin(d), 0.36)
             + '<rect x="-44" y="26" width="88" height="22" rx="9" fill="#FFFFFF"/><rect x="-44" y="56" width="88" height="22" rx="9" fill="#FFFFFF"/>'
             + '<rect x="-36" y="33" width="40" height="8" rx="4" fill="#5FD0C4"/><rect x="-36" y="63" width="52" height="8" rx="4" fill="#5FD0C4"/>')
    return [ground(240, 372, 90), at(240, 226, o_phone(d, inner), 1.1), at(410, 282, o_court(d), 0.82),
            decor([(410, 150, 16), (130, 130, 12), (480, 210, 10)])]


def s_join(d):
    return [ground(300, 352, 200), at(190, 256, o_person(d, "#FF6F59"), 0.88), at(410, 256, o_person(d, "#086B62"), 0.88),
            at(300, 240, o_person(d, "#0F9D8F"), 1.1), at(300, 96, o_shuttle(d), 0.17, 12), decor([(120, 140, 14), (480, 140, 14)])]


def s_play(d):
    st = "".join(at(x, 0, o_star(d), 0.32) for x in (-56, 0, 56))
    return [ground(240, 372, 80), at(238, 200, o_racket(d), 1.0, -18), at(392, 170, o_shuttle(d, True), 0.3, 42),
            at(396, 310, st), decor([(130, 110, 12), (490, 240, 12)])]


SCENES = [
    ("empty-no-games-nearby", s_no_games, "No games nearby yet", "Nobody has opened a game near you, so book a court and start one.", "Book a court"),
    ("empty-no-bookings", s_no_bookings, "No bookings yet", "Your upcoming courts will show here once you have booked.", "Find a court"),
    ("empty-no-courts-free", s_no_courts, "No courts free then", "Every court is taken at that time, so try another slot or day.", "Change time"),
    ("empty-no-search-results", s_no_results, "Nothing matches that", "Try a different postcode, club name or date.", "Clear filters"),
    ("empty-no-notifications", s_no_notifications, "All quiet for now", "We will let you know when a game or booking needs you.", "Browse games"),
    ("empty-no-players-yet", s_no_players, "No players yet", "Share your game so others at your level can join.", "Share game"),
    ("error-payment-failed", s_pay_failed, "Payment did not go through", "You have not been charged, so check your card and try again.", "Try again"),
    ("error-slot-taken", s_slot_taken, "That slot just went", "Someone booked it a moment ago and you have not been charged.", "See other slots"),
    ("error-offline", s_offline, "You are offline", "Check your connection and we will pick up where you left off.", "Retry"),
    ("error-generic", s_generic, "Something went wrong", "That one is on us, so please try again in a moment.", "Try again"),
    ("error-location-off", s_location_off, "Location is switched off", "Turn it on to see courts near you, or search by postcode.", "Open settings"),
    ("error-session-expired", s_session, "Please sign in again", "You were signed out to keep your account safe.", "Sign in"),
    ("success-booking-confirmed", s_booked, "Court booked", "Your confirmation is in My Bookings and on its way by email.", "View booking"),
    ("success-game-created", s_game_created, "Your game is live", "Players at your level can now find it and join.", "Share game"),
    ("success-rating-sent", s_rating, "Thanks for rating", "Your feedback keeps levels fair for everyone.", "Done"),
    ("success-refund-processed", s_refund, "Refund on its way", "It should reach your account within 5 to 10 working days.", "Back to bookings"),
    ("onboarding-find-a-court", s_find, "Find a court fast", "See live availability at clubs near you and book in seconds.", "Next"),
    ("onboarding-join-a-game", s_join, "Join games at your level", "Pick a game, pay your share and turn up to play.", "Next"),
    ("onboarding-play-and-rate", s_play, "Play, then rate", "Rate the players you meet so everyone gets better matches.", "Get started"),
]

if __name__ == "__main__":
    copy = {}
    pngs = []
    for name, fn, head, body, btn in SCENES:
        d = Doc(600, 450)
        tint = "#FFEDE9" if name.startswith("error") else "#E6F6F4"
        d.add(blob(tint), dots([(92, 250, 7), (512, 258, 9), (300, 52, 6)]))
        d.add(*fn(d))
        svg = os.path.join(OUT, name + ".svg")
        png = os.path.join(OUT, name + ".png")
        d.save(svg, png, 1200)
        pngs.append(png)
        assert len(head.split()) <= 6, head
        copy[name] = {"headline": head, "body": body, "button": btn}
    with open(os.path.join(OUT, "copy.json"), "w", encoding="ascii") as fh:
        json.dump(copy, fh, indent=2)
    sheet(pngs, os.path.join(PREV, "illustrations.png"), cols=5, cell=360, bg="#FFFFFF", pad=6)
    print("illustrations done", len(pngs))
