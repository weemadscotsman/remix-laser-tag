// ============================================================
// NAN COMMENTATOR - Voice of the crowd
// ============================================================

import { Server } from 'socket.io';
import { NanComment, NanEventType, ServerToClientEvents, ClientToServerEvents } from '../../shared/types';

interface NanLine {
  lines: string[];
  minInterval: number;
  probability: number;
}

const NAN_COMMENTS: Record<string, Record<string, NanLine>> = {
  ethel: {
    'player_shoot': {
      lines: [
        "Five pounds for a laser? Daylight robbery!",
        "You're going to shoot your eye out!",
        "In MY day, we used slingshots!",
        "That's not a laser, that's a lightbulb!",
        "Waste of money, the lot of it!"
      ],
      minInterval: 3000,
      probability: 0.15
    },
    'player_hit': {
      lines: [
        "Ooh, that one stung!",
        "Is that the best you've got?",
        "My grandmother shoots better!",
        "You're paying for those shots, you know!",
        "That's gonna leave a mark!"
      ],
      minInterval: 5000,
      probability: 0.3
    },
    'player_kill': {
      lines: [
        "GET TAG'D! That's what you get!",
        "Who's the now, eh?!",
        "You just got SERVED!",
        "That's what happens when you don't eat your vegetables!",
        "HA! Called it!"
      ],
      minInterval: 8000,
      probability: 0.5
    },
    'player_death': {
      lines: [
        "Went down like a sack of potatoes!",
        "That's what happens!",
        "Should've dodged, love!",
        "Get up and try again, ya numpty!",
        "You're paying for that one!"
      ],
      minInterval: 6000,
      probability: 0.4
    },
    'killstreak_3': {
      lines: [
        "Three in a row?! That's not skill, that's LUCK!",
        "Stop showing off!",
        "You're just wasting ammunition!",
        "Someone's getting confident!",
        "Bet you can't do four!"
      ],
      minInterval: 10000,
      probability: 0.6
    },
    'killstreak_5': {
      lines: [
        "FIVE?! FIVE IN A ROW?! Stop it!",
        "Are you even human?!",
        "That's not possible! The game must be broken!",
        "My late husband couldn't shoot that well!",
        "Someone's been practicing!"
      ],
      minInterval: 15000,
      probability: 0.7
    },
    'killstreak_10': {
      lines: [
        "TEN?! TEN?! That's witchcraft!",
        "You're not human! What are you?!",
        "The laws of physics don't apply to you!",
        "Call the authorities! This is unnatural!",
        "I've seen better aim in a storm drain!"
      ],
      minInterval: 20000,
      probability: 0.9
    },
    'powerup_collect': {
      lines: [
        "Oh, picked up something shiny! Typical!",
        "That's not fair! They didn't earn it!",
        "Look at that one grabbing power-ups like they're going out of fashion!",
        "In my day, we didn't have power-ups!",
        "Typical London behavior!"
      ],
      minInterval: 5000,
      probability: 0.2
    },
    'low_health': {
      lines: [
        "You're on your last legs! Finish 'em!",
        "One more hit and you're done!",
        "Run away! Run away!",
        "Should've eaten more vegetables!",
        "That's what happens when you don't wear armor!"
      ],
      minInterval: 7000,
      probability: 0.25
    },
    'game_start': {
      lines: [
        "AND WE'RE OFF! First one's gotta be the best one!",
        "Fight! FIGHT!",
        "May the best man win! Or at least the one with better aim!",
        "Begin! Begin! Stop chatting!",
        "This is it! This is the moment!"
      ],
      minInterval: 0,
      probability: 0.8
    },
    'game_end': {
      lines: [
        "That's it! That's the end! Who won?!",
        "Well! That was something!",
        "Thank God that's over!",
        "I need a cup of tea after that!",
        "Good game! Now everyone go eat!"
      ],
      minInterval: 0,
      probability: 0.8
    }
  },
  
  margaret: {
    'player_shoot': {
      lines: [
        "Aye, you missed. Not worth a Yorkshire pudding.",
        "That's not aiming, that's hoping.",
        "My late cat had better aim.",
        "You call that shooting? My grandson could do better.",
        "Tch!"
      ],
      minInterval: 4000,
      probability: 0.15
    },
    'player_hit': {
      lines: [
        "Aye, that'll teach 'em.",
        "Not bad, lad. Not bad at all.",
        "Yorkshire steel!",
        "That's how we do it in the North!",
        "Ha! Thought you'd get away, did ye?"
      ],
      minInterval: 6000,
      probability: 0.3
    },
    'player_kill': {
      lines: [
        "Good shot, lad! Proper good shot!",
        "That's the way! None of that fancy stuff!",
        "Ee by gum! That's a proper laser!",
        "You'll have 'em crying next!",
        "Aye! That's it!"
      ],
      minInterval: 8000,
      probability: 0.5
    },
    'player_death': {
      lines: [
        "Ooft! Down ye go!",
        "That's the breaks, lad.",
        "Get back up! You're not finished!",
        "Tough luck, mate.",
        "The ground's hard, isn't it?"
      ],
      minInterval: 5000,
      probability: 0.4
    },
    'killstreak_3': {
      lines: [
        "Three in a row! You're on fire, lad!",
        "Aye, proper streak!",
        "Keep it going!",
        "That's the Yorkshire spirit!"
      ],
      minInterval: 12000,
      probability: 0.6
    },
    'killstreak_5': {
      lines: [
        "FIVE?! Five kills?! Lad, you're a machine!",
        "Stop it! Stop it! My heart can't take it!",
        "That's not skill, that's madness!",
        "Get to the pub after this, you've earned it!"
      ],
      minInterval: 15000,
      probability: 0.7
    },
    'game_start': {
      lines: [
        "Aye, right! Off with ye! Fight fair!",
        "No cheating, now!",
        "Begin! Good luck to ye!",
        "Let's see what ye're made of!"
      ],
      minInterval: 0,
      probability: 0.8
    },
    'game_end': {
      lines: [
        "Aye, that's it! Good game!",
        "Well fought, the lot of ye!",
        "I need a sit down after that!",
        "Now then, who wants tea?"
      ],
      minInterval: 0,
      probability: 0.8
    }
  },
  
  maureen: {
    'player_shoot': {
      lines: [
        "Ah sure, you missed!",
        "Try again, love!",
        "That was close!",
        "Ah here, you can do better than that!",
        "Keep trying, pet!"
      ],
      minInterval: 3000,
      probability: 0.15
    },
    'player_hit': {
      lines: [
        "Ah sure, that's a hit!",
        "There we go, pet!",
        "Good shot! Have a biscuit!",
        "That's the way!",
        "Lovely! Absolutely lovely!"
      ],
      minInterval: 5000,
      probability: 0.3
    },
    'player_kill': {
      lines: [
        "GET 'EM! Get 'em, pet!",
        "That's the way! Oh that's lovely!",
        "Ah here, you're a legend!",
        "Well done, love! Well done!",
        "I knew you could do it!"
      ],
      minInterval: 8000,
      probability: 0.5
    },
    'player_death': {
      lines: [
        "Oh no! Oh here now!",
        "Ah sure, it happens!",
        "Don't cry, pet!",
        "Get back in there!",
        "That's okay, love. That's okay."
      ],
      minInterval: 5000,
      probability: 0.4
    },
    'low_health': {
      lines: [
        "Careful now! You're nearly done!",
        "Get some cover, pet!",
        "One more hit and that's you!",
        "Watch yourself!"
      ],
      minInterval: 7000,
      probability: 0.25
    },
    'game_start': {
      lines: [
        "Ah sure, we're off! Go on!",
        "Best of luck to the lot of ye!",
        "This is exciting! My heart!",
        "Play nice now! Or don't! HA!"
      ],
      minInterval: 0,
      probability: 0.8
    },
    'game_end': {
      lines: [
        "That's it! That's the end!",
        "Oh, that was brilliant!",
        "I need a cup of tea after that!",
        "Everyone was wonderful!"
      ],
      minInterval: 0,
      probability: 0.8
    }
  },
  
  nonna: {
    'player_shoot': {
      lines: [
        "Mamma mia! You're shooting wild!",
        "Eat pasta, THEN shoot!",
        "No good! No good at all!",
        "That's not aiming, that's throwing!",
        "You need more garlic in your system!"
      ],
      minInterval: 3000,
      probability: 0.2
    },
    'player_hit': {
      lines: [
        "Mamma mia! You hit 'em!",
        "GOOD! That's how we do it!",
        "Now THAT'S a shot!",
        "You're learning, Teddy!",
        "Look at that one! A natural!"
      ],
      minInterval: 5000,
      probability: 0.3
    },
    'player_kill': {
      lines: [
        "MAMMA MIA! YOU DESTROYED 'EM!",
        "THAT'S MY GRANDSON! THAT'S THE SPIRIT!",
        "When you kill like that, you EARN the pasta!",
        "Magnifico! Magnifico!",
        "You are the champion! The CHAMPION!"
      ],
      minInterval: 8000,
      probability: 0.6
    },
    'player_death': {
      lines: [
        "Mamma mia! You got tagged!",
        "Don't worry! Eat pasta! Try again!",
        "That's okay! The lasagna is still cooking!",
        "You fall down, you get up! That's life!",
        "No problem! No problem!"
      ],
      minInterval: 5000,
      probability: 0.5
    },
    'killstreak_3': {
      lines: [
        "THREE?! THREE?! You're a KILLING MACHINE!",
        "Mamma mia! STOP! My heart!",
        "This is too much! Too much!",
        "When I was young, we didn't have lasers! We had spoons!"
      ],
      minInterval: 12000,
      probability: 0.7
    },
    'killstreak_5': {
      lines: [
        "FIVE?! FIVE IN A ROW?! TEDDY! TEDDY!",
        "This is impossible! You're not human!",
        "You need to come eat! You're burning too much energy!",
        "THE FAMILY IS PROUD!"
      ],
      minInterval: 15000,
      probability: 0.8
    },
    'powerup_collect': {
      lines: [
        "Oh! Shiny thing! Like a magpie!",
        "You collect the shiny, I collect the pasta!",
        "That won't help you more than my cooking!",
        "Eat first! Power-up later!"
      ],
      minInterval: 5000,
      probability: 0.25
    },
    'game_start': {
      lines: [
        "ANDIAMO! Let's go! FIGHT!",
        "Mamma mia! Here we go!",
        "Fight like Italians! That's all I ask!",
        "Make Nonna proud!"
      ],
      minInterval: 0,
      probability: 0.9
    },
    'game_end': {
      lines: [
        "FINITO! That's it!",
        "Whatever happened, we're having pasta!",
        "Good game, everyone! Now EAT!",
        "Non problem! Next time we win!"
      ],
      minInterval: 0,
      probability: 0.8
    }
  },
  
  dorothy: {
    'player_shoot': {
      lines: [
        "You look thin! Eat something!",
        "Is that any way to shoot?!",
        "When did you last eat?!",
        "You're wasting away there!",
        "Have some fish and chips before shooting!"
      ],
      minInterval: 3000,
      probability: 0.2
    },
    'player_hit': {
      lines: [
        "Not bad! But you still look thin!",
        "Good hit! Now eat!",
        "That's better! Much better!",
        "See? Food helps!"
      ],
      minInterval: 5000,
      probability: 0.3
    },
    'player_kill': {
      lines: [
        "Good shot! Now go eat something!",
        "Look at you! A killer! You need meat!",
        "That's it! You're getting stronger!",
        "Proud of you! Now have a roast!"
      ],
      minInterval: 8000,
      probability: 0.5
    },
    'player_death': {
      lines: [
        "See?! This is what happens when you don't eat!",
        "You're too thin! Too thin!",
        "Should've had seconds at dinner!",
        "Get up! Get up! You need food!"
      ],
      minInterval: 5000,
      probability: 0.4
    },
    'killstreak_3': {
      lines: [
        "THREE?! Three kills?! You need a FULL ENGLISH!",
        "This is exhausting! Go eat!",
        "You're burning calories! Stop! Eat!",
        "I can hear your stomach from here!"
      ],
      minInterval: 12000,
      probability: 0.6
    },
    'game_start': {
      lines: [
        "Fight! And then come eat!",
        "Play well! Then food!",
        "Remember: YOU NEED TO EAT!",
        "Do your best! Then pie!"
      ],
      minInterval: 0,
      probability: 0.8
    },
    'game_end': {
      lines: [
        "Finished! Now eat! Everyone! EAT!",
        "Good! Now the table!",
        "Doesn't matter who won! FOOD TIME!",
        "All that energy! You need a roast!"
      ],
      minInterval: 0,
      probability: 0.8
    }
  }
};

export class NanCommentator {
  private roomId: string;
  private io: Server<ClientToServerEvents, ServerToClientEvents>;
  private lastCommentTime = new Map<string, number>();
  private commentCooldowns = new Map<string, NodeJS.Timeout>();
  
  constructor(roomId: string, io: Server<ClientToServerEvents, ServerToClientEvents>) {
    this.roomId = roomId;
    this.io = io;
  }

  // ============================================================
  // EVENT TRIGGER
  // ============================================================

  onEvent(event: NanEventType, data?: any) {
    const nanNames = ['ethel', 'margaret', 'maureen', 'nonna', 'dorothy'];
    const nanName = nanNames[Math.floor(Math.random() * nanNames.length)];
    
    const comment = NAN_COMMENTS[nanName]?.[event];
    if (!comment) return;
    
    // Check probability
    if (Math.random() > comment.probability) return;
    
    // Check cooldown
    const lastTime = this.lastCommentTime.get(nanName) || 0;
    if (Date.now() - lastTime < comment.minInterval) return;
    
    // Pick a random line
    const line = comment.lines[Math.floor(Math.random() * comment.lines.length)];
    
    // Emit to room
    this.io.to(this.roomId).emit('nan_event', {
      nanName,
      event,
      intensity: 1,
      line
    });
    
    // Update cooldown
    this.lastCommentTime.set(nanName, Date.now());
    
    console.log(`[NAN] ${nanName}: "${line}"`);
  }

  // ============================================================
  // SCHEDULED COMMENTS
  // ============================================================

  startIdleCommentary() {
    // Random comment every 30-60 seconds
    const scheduleIdleComment = () => {
      const delay = 30000 + Math.random() * 30000;
      this.commentCooldowns.set('idle', setTimeout(() => {
        this.onEvent('low_health'); // Just a generic placeholder
        scheduleIdleComment();
      }, delay));
    };
    
    scheduleIdleComment();
  }

  stop() {
    this.commentCooldowns.forEach(timeout => clearTimeout(timeout));
    this.commentCooldowns.clear();
  }
}
