import mongoose from 'mongoose';
import config from '../src/config/index.js';
import User from '../src/models/User.js';
import Community from '../src/models/Community.js';
import Membership from '../src/models/Membership.js';
import Item from '../src/models/Item.js';
import Wallet from '../src/models/Wallet.js';
import { hashPassword } from '../src/common/crypto.js';
import { addDemoFunds } from '@borrowloop/server-core';

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'DemoPassword123!';
const INITIAL_DEMO_BALANCE_PAISE = 10_000_00; // Rs 10,000 in integer paise

const DEMO_USERS = [
  {
    name: 'Aarav Mehta',
    email: 'aarav@borrowloop.demo',
    photoUrl:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
    coordinates: [75.6503, 26.8366], // JKLU Campus, Jaipur
    items: [
      {
        title: 'Sony Alpha A7 IV Mirrorless Camera',
        description:
          'Full-frame 33MP mirrorless camera with 28-70mm kit lens, 2 batteries, and 128GB SD card. Ideal for events, portraits, and 4K video shoots.',
        category: 'electronics_and_gadgets',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 1200_00,
        depositPaise: 5000_00,
        lateFeePerDayPaise: 400_00,
      },
      {
        title: 'DJI Mini 3 Pro Drone Combo',
        description:
          'Lightweight 4K/60fps camera drone with RC controller, 3 flight batteries, and ND filter set. Easy to fly and packable.',
        category: 'electronics_and_gadgets',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1473968512647-3e447244af8f?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 1500_00,
        depositPaise: 6000_00,
        lateFeePerDayPaise: 500_00,
      },
      {
        title: 'Rode Wireless Go II Dual Mic Kit',
        description:
          'Dual-channel wireless microphone system with 2 transmitters, receiver, windshields, and TRS/USB-C cables for interviews and reels.',
        category: 'electronics_and_gadgets',
        condition: 'good',
        photos: [
          'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 450_00,
        depositPaise: 1500_00,
        lateFeePerDayPaise: 150_00,
      },
      {
        title: 'Godox SL-60W Studio LED Light + Softbox',
        description:
          '60W daylight-balanced continuous LED video light with Bowens mount octabox and heavy-duty light stand.',
        category: 'electronics_and_gadgets',
        condition: 'good',
        photos: [
          'https://images.unsplash.com/photo-1527011046414-4781f1f94f8c?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 400_00,
        depositPaise: 1200_00,
        lateFeePerDayPaise: 150_00,
      },
      {
        title: 'Manfrotto Carbon Fiber Travel Tripod',
        description:
          'Sturdy lightweight carbon fiber tripod with fluid ball head, quick-release plate, and padded carry bag.',
        category: 'electronics_and_gadgets',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1516724562728-afc824a36e84?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 300_00,
        depositPaise: 1000_00,
        lateFeePerDayPaise: 100_00,
      },
    ],
  },
  {
    name: 'Priya Nair',
    email: 'priya@borrowloop.demo',
    photoUrl:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80',
    coordinates: [75.648, 26.8375], // Aasra Apartments, Jaipur
    items: [
      {
        title: '4-Person Waterproof Dome Camping Tent',
        description:
          'Double-layer rainproof camping tent with aluminum poles, mesh windows, and stakes. Sets up in under 10 minutes.',
        category: 'outdoor_and_camping',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 550_00,
        depositPaise: 2000_00,
        lateFeePerDayPaise: 200_00,
      },
      {
        title: 'Portable Power Station 500Wh Solar Ready',
        description:
          'Clean silent battery generator with AC outlets, USB-C PD, and car port for camping trips or outdoor shoots.',
        category: 'outdoor_and_camping',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 800_00,
        depositPaise: 3000_00,
        lateFeePerDayPaise: 250_00,
      },
      {
        title: 'GoPro HERO12 Black Action Camera Bundle',
        description:
          'Waterproof 5.3K action camera with chest mount, floating grip, 2 Enduro batteries, and protective case.',
        category: 'electronics_and_gadgets',
        condition: 'new',
        photos: [
          'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 650_00,
        depositPaise: 2500_00,
        lateFeePerDayPaise: 200_00,
      },
      {
        title: '65L Expedition Trekking Backpack + Poles',
        description:
          'Ergonomic waterproof trekking rucksack with rain cover and a pair of lightweight aluminum trekking poles.',
        category: 'outdoor_and_camping',
        condition: 'good',
        photos: [
          'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 250_00,
        depositPaise: 800_00,
        lateFeePerDayPaise: 100_00,
      },
    ],
  },
  {
    name: 'Rohan Kapoor',
    email: 'rohan@borrowloop.demo',
    photoUrl:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
    coordinates: [75.654, 26.8243], // Aashiyana Apartments, Jaipur
    items: [
      {
        title: 'Bosch Cordless Hammer Drill & Bit Set',
        description:
          '18V brushless cordless drill driver with 2 lithium batteries, charger, and 40-piece masonry and wood bit kit.',
        category: 'tools_and_diy',
        condition: 'good',
        photos: [
          'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 350_00,
        depositPaise: 1500_00,
        lateFeePerDayPaise: 150_00,
      },
      {
        title: 'DeWalt Laser Distance Measurer (50m)',
        description:
          'High-accuracy digital laser measure for interior design, furniture fitting, and room layout planning.',
        category: 'tools_and_diy',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 250_00,
        depositPaise: 1000_00,
        lateFeePerDayPaise: 100_00,
      },
      {
        title: 'Heavy-Duty 6-Step Folding Ladder',
        description:
          'Non-slip wide-step aluminum household ladder rated up to 150 kg. Great for painting, curtains, and ceiling lights.',
        category: 'tools_and_diy',
        condition: 'good',
        photos: [
          'https://images.unsplash.com/photo-1572981779307-38b8cabb2407?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 200_00,
        depositPaise: 800_00,
        lateFeePerDayPaise: 100_00,
      },
      {
        title: 'Karcher K2 High-Pressure Car & Patio Washer',
        description:
          'Compact electric pressure washer with dirt blaster nozzle, foam lance, and 5m hose for balconies, bikes, and cars.',
        category: 'home_and_kitchen',
        condition: 'good',
        photos: [
          'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 450_00,
        depositPaise: 1800_00,
        lateFeePerDayPaise: 150_00,
      },
      {
        title: 'Precision Soldering & Electronics Repair Kit',
        description:
          'Temperature-controlled soldering iron, digital multimeter, helping hands, and precision screwdriver set.',
        category: 'tools_and_diy',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 200_00,
        depositPaise: 700_00,
        lateFeePerDayPaise: 100_00,
      },
    ],
  },
  {
    name: 'Ananya Iyer',
    email: 'ananya@borrowloop.demo',
    photoUrl:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
    coordinates: [75.661, 26.842], // New Door Apartments, Jaipur
    items: [
      {
        title: 'Fender Player Stratocaster Electric Guitar',
        description:
          'Sunburst Stratocaster with gig bag, strap, picks, and instrument cable. Freshly set up with low action.',
        category: 'musical_instruments',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1510915361894-db8b60106cb1?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 700_00,
        depositPaise: 3500_00,
        lateFeePerDayPaise: 250_00,
      },
      {
        title: 'Sony WH-1000XM5 Noise-Cancelling Headphones',
        description:
          'Flagship ANC wireless headphones with carry case and airplane adapter. Perfect for flights, deep work, and mixing.',
        category: 'electronics_and_gadgets',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 350_00,
        depositPaise: 1500_00,
        lateFeePerDayPaise: 150_00,
      },
      {
        title: 'Akai MPK Mini MK3 MIDI Keyboard Controller',
        description:
          '25-key compact USB MIDI controller with 8 backlit MPC pads and assignable knobs for music production.',
        category: 'musical_instruments',
        condition: 'good',
        photos: [
          'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 300_00,
        depositPaise: 1200_00,
        lateFeePerDayPaise: 100_00,
      },
      {
        title: 'Focusrite Scarlett 2i2 USB Audio Interface',
        description:
          'Studio-grade 2-in/2-out USB-C audio interface for recording vocals, podcasts, and acoustic instruments.',
        category: 'musical_instruments',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 350_00,
        depositPaise: 1400_00,
        lateFeePerDayPaise: 150_00,
      },
    ],
  },
  {
    name: 'Kabir Sharma',
    email: 'kabir@borrowloop.demo',
    photoUrl:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80',
    coordinates: [75.6525, 26.8345], // Mahindra SEZ, Ajmer Road, Jaipur
    items: [
      {
        title: 'Nintendo Switch OLED + Mario Kart & 4 Joy-Cons',
        description:
          'Complete party gaming console setup with dock, HDMI cable, 4 controllers, Mario Kart 8 Deluxe, and Super Smash Bros.',
        category: 'board_games_and_hobbies',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1578303512597-81e6cc155b3e?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 600_00,
        depositPaise: 2500_00,
        lateFeePerDayPaise: 200_00,
      },
      {
        title: 'Catan, Codenames & Ticket to Ride Party Pack',
        description:
          'Curated 3-game strategy and party board game bundle in pristine condition with all cards and tokens.',
        category: 'board_games_and_hobbies',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 200_00,
        depositPaise: 600_00,
        lateFeePerDayPaise: 50_00,
      },
      {
        title: 'Epson Full HD Portable Projector + 100" Screen',
        description:
          'Bright 3000-lumen 1080p home theater projector with HDMI/FireStick support and foldable 100-inch screen for movie nights.',
        category: 'party_and_events',
        condition: 'like_new',
        photos: [
          'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 900_00,
        depositPaise: 3500_00,
        lateFeePerDayPaise: 300_00,
      },
      {
        title: 'Yonex Astrox Badminton & Weekend Sports Kit',
        description:
          '2 carbon-fiber badminton rackets, shuttlecocks, net set, and carry bag for weekend outdoor games.',
        category: 'sports_and_fitness',
        condition: 'good',
        photos: [
          'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=800&q=80',
        ],
        rentPerDayPaise: 250_00,
        depositPaise: 800_00,
        lateFeePerDayPaise: 100_00,
      },
    ],
  },
];

async function seedDemo() {
  console.info(`Connecting to MongoDB: ${config.MONGODB_URI.replace(/\/\/.*@/, '//<redacted>@')}`);
  await mongoose.connect(config.MONGODB_URI);

  try {
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const createdUsers = [];

    // 1. Seed 5 Demo Users + Demo Wallets (via double-entry ledgerService)
    for (const u of DEMO_USERS) {
      let user = await User.findOne({ email: u.email });
      if (!user) {
        user = await User.create({
          name: u.name,
          email: u.email,
          passwordHash,
          photoUrl: u.photoUrl,
          role: 'user',
          emailVerified: true,
          status: 'active',
          trustScore: 95,
          ratingAvg: 4.9,
          ratingCount: 6,
          approxLocation: { type: 'Point', coordinates: u.coordinates },
          termsAcceptedAt: new Date(),
          ageConfirmedAt: new Date(),
        });
        console.info(`Created demo user: ${u.email}`);
      } else {
        console.info(`Demo user already exists: ${u.email}`);
      }

      const wallet = await Wallet.getOrCreate(user._id);
      if (wallet.availablePaise === 0 && wallet.frozenPaise === 0) {
        await addDemoFunds({
          userId: user._id,
          amountPaise: INITIAL_DEMO_BALANCE_PAISE,
          meta: { reason: 'seed_demo_account' },
        });
        console.info(`Credited ₹10,000.00 Demo Money to ${u.email}`);
      }

      createdUsers.push({ doc: user, spec: u });
    }

    // 2. Replace old communities with JKLU, Jaipur neighborhood communities
    const communityDefs = [
      {
        name: 'JKLU Campus (JK Lakshmipat University)',
        slug: 'jklu-campus-jaipur',
        description:
          'Students, faculty, and staff at JKLU Mahapura sharing electronics, books, lab gear, and daily essentials.',
        city: 'Jaipur',
        coordinates: [75.6503, 26.8366],
        owner: createdUsers[0].doc._id,
      },
      {
        name: 'Aasra Apartments',
        slug: 'aasra-apartments-jaipur',
        description:
          'Neighborhood sharing circle for residents of Samanvay Aasra Apartments near Mahindra SEZ, Ajmer Road.',
        city: 'Jaipur',
        coordinates: [75.648, 26.8375],
        owner: createdUsers[1].doc._id,
      },
      {
        name: 'Aashiyana Apartments (Ashiana Umang)',
        slug: 'aashiyana-apartments-jaipur',
        description:
          'Community tools, home appliances, sports kits, and event gear for Ashiana Umang residents near Mahapura.',
        city: 'Jaipur',
        coordinates: [75.654, 26.8243],
        owner: createdUsers[2].doc._id,
      },
      {
        name: 'New Door Apartments (Samanvay The New Door)',
        slug: 'new-door-apartments-jaipur',
        description:
          'Peer-to-peer borrowing and lending for Samanvay The New Door residents on Mahapura Road, Jaipur.',
        city: 'Jaipur',
        coordinates: [75.661, 26.842],
        owner: createdUsers[3].doc._id,
      },
    ];

    const targetSlugs = communityDefs.map((c) => c.slug);
    const oldCommunities = await Community.find({ slug: { $nin: targetSlugs } }, { _id: 1 }).lean();
    if (oldCommunities.length > 0) {
      const oldIds = oldCommunities.map((c) => c._id);
      await Membership.deleteMany({ communityId: { $in: oldIds } });
      await Community.deleteMany({ _id: { $in: oldIds } });
      console.info(`Deleted ${oldCommunities.length} old communities and their memberships.`);
    }

    const communities = [];
    for (const cDef of communityDefs) {
      let comm = await Community.findOne({ slug: cDef.slug });
      if (!comm) {
        comm = await Community.create({
          name: cDef.name,
          slug: cDef.slug,
          description: cDef.description,
          type: 'public',
          ownerId: cDef.owner,
          city: cDef.city,
          location: { type: 'Point', coordinates: cDef.coordinates },
          memberCount: createdUsers.length,
          status: 'active',
        });
        console.info(`Created community: ${comm.name}`);
      }
      communities.push(comm);

      // Ensure all 5 demo users are active members so they can immediately borrow from each other
      for (const { doc: userDoc } of createdUsers) {
        const existingMem = await Membership.findOne({
          communityId: comm._id,
          userId: userDoc._id,
        });
        if (!existingMem) {
          await Membership.create({
            communityId: comm._id,
            userId: userDoc._id,
            role: userDoc._id.equals(cDef.owner) ? 'owner' : 'member',
            status: 'active',
          });
        }
      }
    }

    // 3. Seed 4-5 Product Listings per Account
    let itemsCreated = 0;
    const allCommunityIds = communities.map((c) => c._id);

    await Item.updateMany(
      { ownerId: { $in: createdUsers.map((u) => u.doc._id) } },
      { $set: { communityIds: allCommunityIds } },
    );

    for (const { doc: userDoc, spec } of createdUsers) {
      for (const itemSpec of spec.items) {
        const existing = await Item.findOne({
          ownerId: userDoc._id,
          title: itemSpec.title,
        });
        if (!existing) {
          await Item.create({
            ownerId: userDoc._id,
            title: itemSpec.title,
            description: itemSpec.description,
            category: itemSpec.category,
            condition: itemSpec.condition,
            photos: itemSpec.photos,
            rentPerDayPaise: itemSpec.rentPerDayPaise,
            depositPaise: itemSpec.depositPaise,
            lateFeePerDayPaise: itemSpec.lateFeePerDayPaise,
            minDays: 1,
            maxDays: 14,
            communityIds: allCommunityIds,
            location: {
              type: 'Point',
              coordinates: spec.coordinates,
            },
            status: 'active',
          });
          itemsCreated += 1;
        }
      }
    }

    console.info('========================================================');
    console.info(
      `SEED COMPLETE: 5 demo accounts, ${communities.length} communities, ${itemsCreated} new items created.`,
    );
    console.info(`Shared Password for all demo accounts: ${DEMO_PASSWORD}`);
    for (const { doc, spec } of createdUsers) {
      console.info(`  - ${doc.name} (${doc.email}) : ${spec.items.length} listings`);
    }
    console.info('========================================================');
  } finally {
    await mongoose.disconnect();
    console.info('Disconnected from database.');
  }
}

seedDemo().catch((err) => {
  console.error('Demo seed failed:', err);
  process.exit(1);
});
