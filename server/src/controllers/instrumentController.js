const instrumentService = require('../services/instrumentService');

async function list(req, res) {
  const instruments = await instrumentService.listInstruments(req.validatedQuery);
  res.status(200).json({
    success: true,
    data: { instruments },
    meta: { count: instruments.length },
  });
}

async function getById(req, res) {
  const instrument = await instrumentService.getInstrumentById(req.validatedParams.id);
  res.status(200).json({
    success: true,
    data: { instrument },
  });
}

async function create(req, res) {
  const instrument = await instrumentService.createInstrument(req.body);
  res.status(201).json({
    success: true,
    data: { instrument },
  });
}

async function update(req, res) {
  const instrument = await instrumentService.updateInstrument(req.validatedParams.id, req.body);
  res.status(200).json({
    success: true,
    data: { instrument },
  });
}

async function updateStatus(req, res) {
  const instrument = await instrumentService.setInstrumentStatus(
    req.validatedParams.id,
    req.body.isActive
  );
  res.status(200).json({
    success: true,
    data: { instrument },
  });
}

async function remove(req, res) {
  const result = await instrumentService.deleteInstrument(req.validatedParams.id);
  res.status(200).json({
    success: true,
    data: result,
  });
}

module.exports = {
  list,
  getById,
  create,
  update,
  updateStatus,
  remove,
};

