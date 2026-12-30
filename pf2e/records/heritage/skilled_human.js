// Skilled Human (Player Core p. 63): "You become trained in one skill of your choice. At 5th level, you become an
// expert in the chosen skill."
export default {
  entry_id: 'd8eeeb45-5435-4f0d-a2c6-25f836e6448d',
  choices: [{
    id: 'skill', level: 1, from: { list: 'skills' }, new: 'skill',
    effects: [{ target: 'rank.skills.{pick}', op: 'rank', value: 1 }, { target: 'rank.skills.{pick}', op: 'rank', value: 2, level: 5 },
      // Trained before the class (fc82.38): a class that trains it too gives another skill (Player Core p. 92).
      { target: 'skills.before_class.{pick}', op: 'rank', value: 1 }],
  }],
};
